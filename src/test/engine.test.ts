import { describe, it, expect } from "vitest";
import { decompose, detectKind, extractEntities } from "@/lib/decompose";
import { scoreSubClaim, aggregate, buildMatrix, collectCitations } from "@/lib/consensus";
import { verify } from "@/lib/engine";
import { stanceFromText } from "@/lib/evidence";
import type { SubClaim, Worker, WorkerResult } from "@/lib/types";
import { overlapScore, numericConflict, extractNumbers } from "@/lib/nlp";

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
    // both share different urls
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
  });

  it("rejects empty input", async () => {
    await expect(verify("  ")).rejects.toThrow(/Empty/);
  });
});
