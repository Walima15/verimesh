import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { decompose, detectKind, extractEntities } from "@/lib/decompose";
import { scoreSubClaim, aggregate, buildMatrix, collectCitations } from "@/lib/consensus";
import { verify } from "@/lib/engine";
import { stanceFromText } from "@/lib/evidence";
import type { SubClaim, Worker, WorkerResult } from "@/lib/types";
import { overlapScore, numericConflict, extractNumbers } from "@/lib/nlp";
import { decodeAllDynamicInfo, displayName } from "@/lib/scale";
import { mentionedTokenId, pickSearchCoin, pickWikiCandidate, wikiQueryFor, extractNetuids, scholarlyAnchors, isLivePriceClaim } from "@/lib/match";
import { wikiEvidenceForClaim } from "@/lib/evidence";
import { redactSecrets, resolveWorkerContext } from "@/lib/keys";
import { chainEvidence, clauseForNetuid } from "@/lib/identity";
import { foldText } from "@/lib/nlp";
import { evmCheckFor } from "@/lib/evm";
import { hippiusQueryFor, modelMatches } from "@/lib/hippius";

describe("decompose", () => {
  it("splits multi-sentence claims into atomic sub-claims", () => {
    const subs = decompose("Water boils at 100C. Einstein published relativity in 1905.");
    expect(subs.length).toBeGreaterThanOrEqual(2);
    expect(subs[0].index).toBe(0);
    expect(subs[1].index).toBe(1);
  });

  it("detects crypto kind and extracts entities", () => {
    expect(detectKind("Bitcoin trades above $100k")).toBe("crypto");
    const ents = extractEntities("Bittensor TAO Finney network");
    expect(ents.some((e) => /Bittensor|TAO|Finney/.test(e))).toBe(true);
  });

  it("returns empty for blank input", () => {
    expect(decompose("   ")).toEqual([]);
  });
});

describe("nlp helpers", () => {
  it("computes overlap and numeric conflict", () => {
    expect(overlapScore("bitcoin price is high", "the bitcoin price rose higher")).toBeGreaterThan(0.4);
    expect(numericConflict(100, 1000)).toBe(true);
    expect(numericConflict(100, 105)).toBe(false);
    expect(extractNumbers("$1.5 billion")).toContain(1.5e9);
    expect(extractNumbers("1 trillion dollars")).toContain(1e12);
  });
});

describe("consensus scoring", () => {
  const sub: SubClaim = { index: 0, text: "Water boils at 100C", kind: "general", entities: ["Water"] };

  function worker(id: string, stance: "support" | "contradict" | "neutral", weight = 0.8): WorkerResult {
    return {
      id, label: id, routeKind: "public-source", route: id, ok: true, latencyMs: 10,
      evidence: [{ stance, weight, summary: "t", citations: [{ title: id, url: "https://example.com/" + id }] }],
    };
  }

  it("scores support vs contradict and builds matrix", () => {
    const workers = [worker("a", "support"), worker("b", "support"), worker("c", "contradict", 0.3)];
    const scored = scoreSubClaim(sub, workers);
    expect(scored.stance).toBe("support");
    expect(scored.confidence).toBeGreaterThan(0);
    const matrix = buildMatrix([sub], workers);
    expect(matrix[0]).toHaveLength(3);
    expect(matrix[0][0].stance).toBe("support");
  });

  it("aggregates Verified / Contested / Unverified", () => {
    const strong = [scoreSubClaim(sub, [worker("a", "support"), worker("b", "support")])];
    expect(aggregate(strong).verdict).toBe("Verified");

    const clash = [scoreSubClaim(sub, [worker("a", "contradict", 0.9), worker("b", "support", 0.2)])];
    expect(aggregate(clash).verdict).toBe("Contested");

    expect(aggregate([]).verdict).toBe("Unverified");
  });

  it("dedupes citations", () => {
    const cites = collectCitations([worker("a", "support"), worker("a2", "support")]);
    expect(cites.length).toBe(2);
  });
});

describe("stanceFromText", () => {
  it("supports overlapping corroborating text", () => {
    const ev = stanceFromText(
      "Bittensor is a decentralized machine learning network",
      "Bittensor is an open-source decentralized machine learning network that incentivizes digital commodities",
      [{ title: "wiki", url: "https://en.wikipedia.org/wiki/Bittensor" }]
    );
    expect(ev.stance).toBe("support");
    expect(ev.citations[0].url).toContain("wikipedia");
  });

  it("does not contradict a true boiling claim because the article also says 0 C or uses the word not", () => {
    const ev = stanceFromText(
      "Water boils at 100 degrees Celsius at standard atmospheric pressure.",
      "Water is vital for life, despite not providing food energy. At standard pressure, water boils at 100 °C and freezes at 0 °C.",
      [{ title: "Water", url: "https://en.wikipedia.org/wiki/Water" }]
    );
    expect(ev.stance).toBe("support");
  });

  it("contradicts a wrong boiling point from the overlapping sentence", () => {
    const ev = stanceFromText(
      "Water boils at 50 degrees Celsius at standard atmospheric pressure.",
      "Water reaches maximum density at 3.98 °C (39.16 °F). At 1 atm, water boils at 100 °C (212 °F).",
      [{ title: "Water", url: "https://en.wikipedia.org/wiki/Water" }]
    );
    expect(ev.stance).toBe("contradict");
  });

  it("supports Einstein 1905 even when the article contains unrelated negation", () => {
    const ev = stanceFromText(
      "Einstein published the special theory of relativity in 1905.",
      "Albert Einstein was a physicist best known for the theory of relativity. In 1905 he published the special theory of relativity. God does not play dice.",
      [{ title: "Albert Einstein", url: "https://en.wikipedia.org/wiki/Albert_Einstein" }]
    );
    expect(ev.stance).toBe("support");
  });

  it("does not let Wikipedia lexical overlap support a live Bitcoin price claim", () => {
    const ev = wikiEvidenceForClaim(
      "Bitcoin trades above $1,000,000 USD.",
      "Bitcoin is a cryptocurrency. In December 2024, bitcoin price reached $100,000 for the first time.",
      [{ title: "Bitcoin", url: "https://en.wikipedia.org/wiki/Bitcoin" }]
    );
    expect(ev.stance).toBe("neutral");
    expect(isLivePriceClaim("Bitcoin trades above $1,000,000 USD.")).toBe(true);
  });

  it("does not treat a subnet id as contradicted by an unrelated year", () => {
    const ev = stanceFromText(
      "Bittensor subnet 64 is Chutes.",
      "Bittensor was launched in 2019 as a decentralized network.",
      [{ title: "Bittensor", url: "https://fr.wikipedia.org/wiki/Bittensor" }]
    );
    expect(ev.stance).not.toBe("contradict");
  });

  it("scores a folded French Bittensor extract as support", () => {
    const extract = foldText("Bittensor est un protocole open source de réseau décentralisé. Des modèles d'IA sont soumis à des processus d'apprentissage automatique.");
    const ev = stanceFromText(
      foldText("Bittensor is a decentralized machine learning network."),
      extract,
      [{ title: "Bittensor", url: "https://fr.wikipedia.org/wiki/Bittensor" }]
    );
    expect(ev.stance).toBe("support");
  });
});

describe("entity matching", () => {
  it("does not use USD as a scholarly anchor", () => {
    expect(scholarlyAnchors(["Bitcoin", "USD"], "Bitcoin trades above $1,000,000 USD.")).toEqual(["Bitcoin"]);
    expect(scholarlyAnchors(["Water", "Celsius"], "Water boils at 100 degrees Celsius.")).toEqual(["Water"]);
  });

  it("does not treat a bare number as a token", () => {
    expect(mentionedTokenId("TAO has a market cap above 1 trillion dollars.")).toBe("bittensor");
    const picked = pickSearchCoin("TAO has a market cap above 1 trillion dollars.", [
      { id: "1-token", name: "1", symbol: "1", market_cap_rank: null },
      { id: "bittensor", name: "Bittensor", symbol: "tao", market_cap_rank: 40 },
    ]);
    expect(picked?.id).not.toBe("1-token");
  });

  it("rejects the Tao philosophy page for a TAO token claim", () => {
    const page = pickWikiCandidate(
      "TAO has a market cap above 1 trillion dollars.",
      "TAO",
      [
        { key: "Tao", title: "Tao", description: "Philosophical concept native to China", excerpt: "The Tao or Dao is the source" },
        { key: "Bittensor", title: "Bittensor", description: "decentralized network", excerpt: "Bittensor token TAO" },
      ]
    );
    expect(page?.key).not.toBe("Tao");
  });

  it("biases Bittensor queries away from a bare TAO ticker", () => {
    expect(wikiQueryFor("TAO has a market cap above 1 trillion dollars.", ["TAO"])).toBe("Bittensor");
    expect(extractNetuids("Bittensor subnet 64 is Chutes.")).toEqual([64]);
  });

  it("prefers the Water and Albert Einstein pages over nearby titles", () => {
    const water = pickWikiCandidate(
      "Water boils at 100 degrees Celsius at standard atmospheric pressure.",
      "Water",
      [
        { key: "Water", title: "Water", description: "Chemical compound of hydrogen and oxygen", excerpt: "Water is an inorganic compound" },
        { key: "Water_polo", title: "Water polo", description: "Competitive team sport played in water", excerpt: "Water polo is a competitive team sport played in water" },
        { key: "Body_of_water", title: "Body of water", description: "Any significant accumulation of water", excerpt: "A body of water is a significant accumulation of water" },
      ]
    );
    expect(water?.key).toBe("Water");
    const einstein = pickWikiCandidate(
      "Einstein published the special theory of relativity in 1905.",
      "Einstein",
      [
        { key: "Albert_Einstein", title: "Albert Einstein", description: "German-born theoretical physicist (1879–1955)", excerpt: "best known for developing the theory of relativity" },
        { key: "Einstein_family", title: "Einstein family", description: "Family of physicist Albert Einstein", excerpt: "The Einstein family is the family of physicist Albert Einstein" },
      ]
    );
    expect(einstein?.key).toBe("Albert_Einstein");
  });

  it("rejects an unrelated English hit for a Bittensor query", () => {
    const page = pickWikiCandidate("Bittensor is a decentralized machine learning network.", "Bittensor", [
      { key: "Mark_Jeffrey_(author)", title: "Mark Jeffrey (author)", description: "American author and entrepreneur", excerpt: "He has written about Bittensor" },
    ]);
    expect(page).toBeNull();
  });
});

describe("Finney identity clauses", () => {
  const subnets = [
    { netuid: 18, name: "Zeus", note: "live" },
    { netuid: 19, name: "blockmachine", note: "live" },
    { netuid: 22, name: "Desearch", note: "live" },
    { netuid: 64, name: "Chutes", note: "live" },
  ];

  it("does not let a later subnet name leak into an earlier clause", () => {
    expect(clauseForNetuid("Bittensor subnet 19 is Chutes and subnet 18 is Corcel.", 19)).toMatch(/Chutes/);
    expect(clauseForNetuid("Bittensor subnet 19 is Chutes and subnet 18 is Corcel.", 19)).not.toMatch(/Corcel/);
  });

  it("supports a live mapping and contradicts the stale one", () => {
    expect(chainEvidence("Bittensor subnet 64 is Chutes.", subnets, 100).stance).toBe("support");
    expect(chainEvidence("Bittensor subnet 19 is Chutes.", subnets, 100).stance).toBe("contradict");
    expect(chainEvidence("Bittensor subnet 18 is Zeus.", subnets, 100).stance).toBe("support");
  });

  it("names the route that served the directory read", () => {
    const evidence = chainEvidence("Bittensor subnet 64 is Chutes.", subnets, 100, "SN19 blockmachine RPC");
    expect(evidence.summary).toContain("SN19 blockmachine RPC");
    expect(evidence.citations[0].title).toContain("SN19 blockmachine RPC");
  });
});

describe("SN19 EVM and SN75 Hippius claim parsing", () => {
  it("detects Base and Ethereum checks and ignores unrelated claims", () => {
    expect(evmCheckFor("Base chain id is 8453.")).toEqual({ chain: "base", kind: "chain-id", claimedChainId: 8453 });
    expect(evmCheckFor("USDC is deployed on Base.")?.address).toBe("0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913");
    expect(evmCheckFor("Water boils at 100 degrees Celsius.")).toBeNull();
    expect(evmCheckFor("The database migration finished.")).toBeNull();
  });

  it("checks Hippius only when a model is named", () => {
    expect(hippiusQueryFor("Hippius SN75 stores the model archive/Qwen3-0.6B.")?.model).toBe("archive/Qwen3-0.6B");
    expect(hippiusQueryFor("Hippius SN75 stores the model not-a-real-model-zz9.")?.model).toBe("not-a-real-model-zz9");
    expect(hippiusQueryFor("Hippius SN75 stores the model archive/Qwen3-0.6B with 12 parameters.")?.parameterCount).toBe(12);
    expect(hippiusQueryFor("Hippius is a storage subnet.")).toBeNull();
    expect(hippiusQueryFor("Water boils at 100 degrees Celsius.")).toBeNull();
    expect(modelMatches("archive/Qwen3-0.6B", "archive", "Qwen3-0.6B")).toBe(true);
    expect(modelMatches("not-a-real-model-zz9", "archive", "Qwen3-0.6B")).toBe(false);
  });
});

describe("Finney SCALE directory", () => {
  it("decodes the recorded dynamic-info fixture", () => {
    const bytes = readFileSync(resolve(__dirname, "fixtures/finney-dynamic-info.bin"));
    const subnets = decodeAllDynamicInfo(bytes);
    const byId = Object.fromEntries(subnets.map((s) => [s.netuid, displayName(s)]));
    expect(subnets.length).toBeGreaterThan(100);
    expect(byId[64]).toBe("Chutes");
    expect(byId[22]).toBe("Desearch");
    expect(byId[4]).toBe("Targon");
    expect(byId[18]).toBe("Zeus");
    expect(byId[19]).toBe("blockmachine");
    expect(byId[75]).toBe("Hippius");
    expect(byId[132]).toBe("kitani");
  });
});

describe("key handling", () => {
  it("prefers a request key and redacts it from errors", () => {
    const ctx = resolveWorkerContext((name) => (name === "x-verimesh-chutes-key" ? "secret-key-123" : null));
    expect(ctx.keys.chutes).toBe("secret-key-123");
    expect(ctx.auth.chutes).toBe("request");
    expect(redactSecrets("failed with secret-key-123", ctx.keys)).not.toContain("secret-key-123");
  });
});

describe("engine with injected workers", () => {
  it("runs end-to-end verification without live network", async () => {
    const fake: Worker = {
      id: "fake", label: "Fake", routeKind: "public-source",
      available: () => true,
      async run(subs) {
        return {
          id: "fake", label: "Fake", routeKind: "public-source", route: "fake://local",
          ok: true, latencyMs: 1,
          evidence: subs.map(() => ({
            stance: "support" as const, weight: 0.9, summary: "ok",
            citations: [{ title: "local", url: "https://example.com/local" }],
          })),
        };
      },
    };
    const report = await verify("Water boils at 100 degrees Celsius. Einstein published relativity in 1905.", { workers: [fake] });
    expect(report.verdict).toBe("Verified");
    expect(report.confidence).toBeGreaterThan(0);
    expect(report.subClaims.length).toBeGreaterThanOrEqual(2);
    expect(report.workers[0].route).toBe("fake://local");
    expect(report.citations[0].url).toContain("example.com");
    expect(report.receipt).toMatch(/^[a-f0-9]{64}$/);
  });

  it("rejects empty input", async () => {
    await expect(verify("  ")).rejects.toThrow(/Empty/);
  });
});
