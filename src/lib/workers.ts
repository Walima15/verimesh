import "server-only";
import type {
  SubClaim, Worker, WorkerResult, WorkerEvidence, Citation, WorkerContext, AuthMode,
} from "./types";
import { extractNumbers, numericConflict, foldText } from "./nlp";
import { stanceFromText, citationSnippet, wikiEvidenceForClaim } from "./evidence";
import { evmRpc, getLiveSubnetDirectory } from "./bittensor";
import { chainEvidence } from "./identity";
import { EXPECTED_CHAIN_ID, evmCheckFor } from "./evm";
import { hippiusQueryFor, modelMatches } from "./hippius";
import { authFor, keyFor, redactSecrets } from "./keys";
import {
  extractNetuids, mentionedTokenId, pickSearchCoin, pickWikiCandidate, scholarlyAnchors, wikiQueryFor,
} from "./match";

const UA = "VeriMesh/0.2 (Bittensor Hackathon; +https://github.com/Walima15/verimesh)";

async function safeJson(url: string, init?: RequestInit, timeout = 8000): Promise<any> {
  const res = await fetch(url, {
    ...init,
    headers: { "user-agent": UA, accept: "application/json", ...(init?.headers || {}) },
    signal: AbortSignal.timeout(timeout),
  });
  if (!res.ok) throw new Error("HTTP " + res.status);
  return res.json();
}

async function withRetry<T>(fn: () => Promise<T>): Promise<{ value: T; attempts: number }> {
  try {
    return { value: await fn(), attempts: 1 };
  } catch (first) {
    try {
      return { value: await fn(), attempts: 2 };
    } catch {
      throw first;
    }
  }
}

function neutral(summary: string): WorkerEvidence {
  return { stance: "neutral", weight: 0, summary, citations: [] };
}

function timed() {
  const start = Date.now();
  return () => Date.now() - start;
}

function skipped(worker: Worker, route: string, note: string, auth: AuthMode = "none"): WorkerResult {
  return {
    id: worker.id, label: worker.label, routeKind: worker.routeKind, route,
    ok: false, latencyMs: 0, evidence: [], status: "skipped", auth, note, netuid: worker.netuid,
  };
}

// ---------- Public-source workers (free, no key) ----------

function stripHtml(text: string): string {
  return (text || "").replace(/<[^>]+>/g, " ").replace(/&[^;]+;/g, " ").replace(/\s+/g, " ").trim();
}

async function wikiSearch(lang: "en" | "fr", query: string): Promise<any[]> {
  const url = "https://" + lang + ".wikipedia.org/w/rest.php/v1/search/page?limit=5&q=" + encodeURIComponent(query);
  let data: any;
  try {
    data = await safeJson(url, undefined, 6000);
  } catch {
    data = await safeJson(url, undefined, 6000);
  }
  return (data?.pages || []).map((p: any) => ({
    ...p,
    excerpt: stripHtml(p.excerpt || ""),
    description: stripHtml(p.description || ""),
  }));
}

async function wikiExtract(lang: "en" | "fr", title: string): Promise<string> {
  const data = await safeJson(
    "https://" + lang + ".wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&redirects=1&format=json&titles=" + encodeURIComponent(title),
    undefined,
    6000
  );
  const pages = data?.query?.pages || {};
  const first = Object.values(pages)[0] as { extract?: string } | undefined;
  return first?.extract || "";
}

async function wikiSummary(lang: "en" | "fr", key: string): Promise<any> {
  return safeJson("https://" + lang + ".wikipedia.org/api/rest_v1/page/summary/" + encodeURIComponent(key));
}

const wikipedia: Worker = {
  id: "wikipedia", label: "Wikipedia Knowledge Graph", routeKind: "public-source",
  available: () => true,
  async run(subs) {
    const stop = timed();
    let route = "en.wikipedia.org plaintext extract";
    try {
      const evidence = await Promise.all(subs.map(async (s): Promise<WorkerEvidence> => {
        if (evmCheckFor(s.text)) return neutral("Base and Ethereum chain state is checked by SN19 RPC, not Wikipedia.");
        if (hippiusQueryFor(s.text)) return neutral("Hippius model storage is checked by the SN75 index, not Wikipedia.");
        const q = wikiQueryFor(s.text, s.entities);
        if (!q) return neutral("No queryable entity.");
        try {
          let enPages: any[] = [];
          try {
            enPages = await wikiSearch("en", q);
          } catch {
            enPages = [];
          }
          let lang: "en" | "fr" = "en";
          let page = pickWikiCandidate(s.text, q, enPages);
          if (!page && /\bbittensor\b/i.test(s.text + " " + q)) {
            const frPages = await wikiSearch("fr", "Bittensor");
            page = pickWikiCandidate(s.text, "Bittensor", frPages.map((p: any) => ({
              ...p,
              excerpt: foldText(p.excerpt || ""),
              description: foldText(p.description || p.excerpt || ""),
            })));
            if (page) lang = "fr";
          }
          if (!page) return neutral("No Wikipedia page matched '" + q + "' closely enough.");
          const title = page.title || page.key;
          let extract = await wikiExtract(lang, title).catch(() => wikiExtract(lang, title).catch(() => ""));
          let used = extract ? "plaintext extract" : "";
          if (!extract) {
            const sum = await wikiSummary(lang, page.key).catch(() => null);
            extract = (sum?.extract || page.excerpt || "") as string;
            used = "REST summary fallback";
          }
          if (!extract) return neutral("Wikipedia returned no extract for '" + title + "'.");
          extract = extract.replace(/={2,}[^=]+={2,}/g, " ").replace(/\s+/g, " ").trim();
          const ids = extractNetuids(s.text);
          if (ids.length && !ids.some((id) => new RegExp("\\b(?:subnet|sn|netuid)\\s*#?\\s*" + id + "\\b", "i").test(extract)) && !/\b(chutes|desearch|targon|zeus|kitani|blockmachine)\b/i.test(extract)) {
            return neutral("Wikipedia page does not discuss this subnet identity.");
          }
          const scored = lang === "fr" ? foldText(extract) : extract;
          route = lang + ".wikipedia.org " + used + (lang === "fr" ? " (no English Bittensor article)" : "");
          const cite: Citation = {
            title: lang === "fr" ? title + " — French Wikipedia" : title,
            url: "https://" + lang + ".wikipedia.org/wiki/" + encodeURIComponent(page.key),
            snippet: citationSnippet(lang === "fr" ? foldText(s.text) : s.text, scored),
          };
          return wikiEvidenceForClaim(lang === "fr" ? foldText(s.text) : s.text, scored, [cite]);
        } catch {
          return neutral("Wikipedia lookup unavailable for '" + q + "'.");
        }
      }));
      return { id: this.id, label: this.label, routeKind: this.routeKind, route, ok: true, latencyMs: stop(), evidence, status: "ok", auth: "none", attempts: 1 };
    } catch (e) {
      return { id: this.id, label: this.label, routeKind: this.routeKind, route, ok: false, latencyMs: stop(), evidence: [], status: "failed", error: String(e) };
    }
  },
};

const crossref: Worker = {
  id: "crossref", label: "Crossref Scholarly Index", routeKind: "public-source",
  available: () => true,
  async run(subs) {
    const stop = timed();
    const route = "api.crossref.org works";
    let attempted = 0;
    let failed = 0;
    let timedOut = 0;
    try {
      const evidence = await Promise.all(subs.map(async (s): Promise<WorkerEvidence> => {
        const q = s.text.slice(0, 120);
        if (extractNetuids(s.text).length) return neutral("Subnet identity is checked against the live directory, not Crossref.");
        if (evmCheckFor(s.text)) return neutral("Base and Ethereum chain state is checked by SN19 RPC, not Crossref.");
        if (hippiusQueryFor(s.text)) return neutral("Hippius model storage is checked by the SN75 index, not Crossref.");
        attempted += 1;
        try {
          const data = await safeJson(
            "https://api.crossref.org/works?rows=5&select=title,DOI,abstract,container-title&query=" + encodeURIComponent(q),
            { headers: { "user-agent": UA + " (mailto:verimesh@users.noreply.github.com)" } },
            5500
          );
          const items = data?.message?.items || [];
          if (!items.length) return neutral("No scholarly works matched.");
          const anchors = scholarlyAnchors(s.entities, s.text);
          const relevant = items.filter((it: any) => {
            const title = Array.isArray(it.title) ? it.title[0] : it.title;
            const abstract = stripHtml(it.abstract || "");
            // Title-only hits are often glossary stubs or jokes. The abstract itself must name the entity.
            if (!abstract) return false;
            const blob = abstract.toLowerCase();
            return anchors.length > 0 && anchors.some((name) => blob.includes(name.toLowerCase()));
          });
          if (!relevant.length) return neutral("Scholarly hits did not mention the claim's main entity.");
          const cites: Citation[] = relevant.map((it: any) => ({
            title: Array.isArray(it.title) ? it.title[0] : (it.title || "Untitled work"),
            url: it.DOI ? "https://doi.org/" + it.DOI : "https://search.crossref.org",
            snippet: stripHtml(it.abstract || "").slice(0, 220) || (Array.isArray(it["container-title"]) ? it["container-title"][0] : "") || "",
          }));
          const corpus = relevant.map((it: any) => [Array.isArray(it.title) ? it.title[0] : it.title, stripHtml(it.abstract || "")].filter(Boolean).join(" ")).join(" ");
          const ev = stanceFromText(s.text, corpus, cites);
          if (ev.stance === "contradict") return { ...ev, stance: "neutral", weight: 0.1, summary: "Related scholarly works found; no clear contradiction." };
          return ev;
        } catch (err) {
          failed += 1;
          const message = err instanceof Error ? err.message : String(err);
          if (/timeout|aborted/i.test(message)) timedOut += 1;
          return neutral(/429/.test(message) ? "Crossref rate limited this lookup." : "Crossref lookup unavailable.");
        }
      }));
      const latencyMs = stop();
      if (attempted > 0 && failed === attempted) {
        return {
          id: this.id, label: this.label, routeKind: this.routeKind, route,
          ok: false, latencyMs, evidence, status: timedOut ? "timeout" : "failed", auth: "none",
          note: timedOut
            ? "Crossref did not answer within 5500 ms. The claim was left to the other sources."
            : "Crossref did not return a usable result. The claim was left to the other sources.",
        };
      }
      return {
        id: this.id, label: this.label, routeKind: this.routeKind, route,
        ok: true, latencyMs, evidence, status: "ok", auth: "none",
        note: failed ? failed + " of " + attempted + " scholarly lookups did not return." : undefined,
      };
    } catch (e) {
      return { id: this.id, label: this.label, routeKind: this.routeKind, route, ok: false, latencyMs: stop(), evidence: [], status: "failed", error: String(e) };
    }
  },
};

const priceCache = new Map<string, { at: number; data: any }>();
const PRICE_TTL_MS = 5 * 60_000;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function coinGeckoPrice(coinId: string): Promise<{ data: any; cached: boolean; stale: boolean }> {
  const hit = priceCache.get(coinId);
  if (hit && Date.now() - hit.at < PRICE_TTL_MS) return { data: hit.data, cached: true, stale: false };
  const url = "https://api.coingecko.com/api/v3/simple/price?vs_currencies=usd&include_market_cap=true&ids=" + encodeURIComponent(coinId);
  let lastError: unknown;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const data = await safeJson(url, undefined, 5000);
      if (data?.[coinId]?.usd != null) {
        priceCache.set(coinId, { at: Date.now(), data });
        return { data, cached: false, stale: false };
      }
      lastError = new Error("CoinGecko price payload missing " + coinId);
    } catch (err) {
      lastError = err;
      const message = err instanceof Error ? err.message : String(err);
      if (/429/.test(message)) await sleep(1600);
    }
    if (attempt === 1) await sleep(400);
  }
  try {
    const coin = await safeJson(
      "https://api.coingecko.com/api/v3/coins/" + encodeURIComponent(coinId) + "?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false",
      undefined,
      5000
    );
    const usd = coin?.market_data?.current_price?.usd;
    const mcap = coin?.market_data?.market_cap?.usd;
    if (usd == null) throw new Error("CoinGecko fallback returned no price");
    const data = { [coinId]: { usd, usd_market_cap: mcap, circulating_supply: coin?.market_data?.circulating_supply } };
    priceCache.set(coinId, { at: Date.now(), data });
    return { data, cached: false, stale: false };
  } catch (err) {
    if (hit) return { data: hit.data, cached: true, stale: true };
    throw lastError instanceof Error ? lastError : err;
  }
}

const PAPRIKA_IDS: Record<string, string> = {
  bitcoin: "btc-bitcoin",
  bittensor: "tao-bittensor",
  ethereum: "eth-ethereum",
  solana: "sol-solana",
};

async function paprikaQuote(coinId: string, query: string): Promise<{ id: string; name: string; symbol: string; usd: number; mcap: number | null }> {
  let paprikaId = PAPRIKA_IDS[coinId];
  let name = coinId;
  let symbol = "";
  if (!paprikaId) {
    const search = await safeJson("https://api.coinpaprika.com/v1/search?c=currencies&limit=5&q=" + encodeURIComponent(query || coinId), undefined, 5000);
    const hit = (search?.currencies || []).find((c: any) => c?.is_active && c?.id && c?.name && !/^\d+$/.test(c.name));
    if (!hit) throw new Error("CoinPaprika found no listed token");
    paprikaId = hit.id;
    name = hit.name;
    symbol = hit.symbol || "";
  }
  const ticker = await safeJson("https://api.coinpaprika.com/v1/tickers/" + encodeURIComponent(paprikaId), undefined, 5000);
  const usd = ticker?.quotes?.USD?.price;
  if (typeof usd !== "number") throw new Error("CoinPaprika returned no price");
  return {
    id: paprikaId,
    name: ticker.name || name,
    symbol: ticker.symbol || symbol,
    usd,
    mcap: typeof ticker?.quotes?.USD?.market_cap === "number" ? ticker.quotes.USD.market_cap : null,
  };
}

const coingecko: Worker = {
  id: "coingecko", label: "Market Check", routeKind: "public-source",
  available: () => true,
  async run(subs) {
    const stop = timed();
    let route = "api.coingecko.com v3 search + simple/price, coins fallback";
    let lookupFailed = false;
    let usedStaleQuote = false;
    let usedPaprika = false;
    try {
      const evidence = await Promise.all(subs.map(async (s): Promise<WorkerEvidence> => {
        const aliasId = mentionedTokenId(s.text);
        const marketClaim = /\b(market cap|mcap|price|trades|trading|usd|supply)\b/i.test(s.text) || /\$/.test(s.text);
        if (!aliasId && !(s.kind === "crypto" && marketClaim)) return neutral("Not a market/crypto claim.");
        try {
          let coinId = aliasId;
          let coinName = aliasId || "";
          let coinSymbol = "";
          if (!coinId) {
            const query = (s.entities.find((e) => e.length > 2 && !/^\d+$/.test(e)) || "").trim();
            if (!query) return neutral("No listed token matched the claim.");
            const search = await safeJson("https://api.coingecko.com/api/v3/search?query=" + encodeURIComponent(query));
            const picked = pickSearchCoin(s.text, search?.coins || []);
            if (!picked) return neutral("No listed token matched the claim.");
            coinId = picked.id;
            coinName = picked.name;
            coinSymbol = picked.symbol;
          }
          const quote = await coinGeckoPrice(coinId);
          const price = quote.data;
          const p = price?.[coinId];
          if (!p) {
            lookupFailed = true;
            return neutral("Token '" + coinId + "' found but no live market data.");
          }
          if (quote.stale) usedStaleQuote = true;
          if (!coinName || coinName === coinId) {
            coinName = coinId === "bittensor" ? "Bittensor" : coinId === "bitcoin" ? "Bitcoin" : coinId;
            coinSymbol = coinId === "bittensor" ? "TAO" : coinId === "bitcoin" ? "BTC" : coinSymbol;
          }
          const aboutSupply = /\b(circulating supply|supply)\b/i.test(s.text);
          let circulating: number | null = typeof p.circulating_supply === "number" ? p.circulating_supply : null;
          if (aboutSupply && circulating == null) {
            const coin = await safeJson(
              "https://api.coingecko.com/api/v3/coins/" + encodeURIComponent(coinId) + "?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false",
              undefined,
              5000
            );
            circulating = typeof coin?.market_data?.circulating_supply === "number" ? coin.market_data.circulating_supply : null;
          }
          const cite: Citation = {
            title: coinName + (coinSymbol ? " (" + coinSymbol.toUpperCase() + ")" : "") + " — live market data",
            url: "https://www.coingecko.com/en/coins/" + coinId,
            snippet: (quote.stale ? "Last successful quote" : quote.cached ? "Cached quote" : "Live price") + " $" + p.usd
              + (p.usd_market_cap ? ", mcap $" + Math.round(p.usd_market_cap).toLocaleString() : "")
              + (circulating != null ? ", circulating supply " + Math.round(circulating).toLocaleString() : ""),
          };
          const nums = extractNumbers(s.text).filter((n) => n >= 1);
          if (nums.length) {
            const aboutMcap = /market cap|mcap/i.test(s.text);
            const aboutPrice = /\bprice\b|\btrades\b|\btrading\b/i.test(s.text);
            const target = aboutSupply && circulating != null && !aboutPrice && !aboutMcap
              ? circulating
              : aboutMcap && p.usd_market_cap ? p.usd_market_cap : p.usd;
            const wantsAbove = /\b(above|over|greater than|more than)\b/i.test(s.text);
            const wantsBelow = /\b(below|under|less than)\b/i.test(s.text);
            if (aboutSupply && circulating == null && !aboutPrice && !aboutMcap) {
              return neutral("CoinGecko returned no circulating supply for this token.");
            }
            if (wantsAbove && nums.some((n) => target < n)) {
              return { stance: "contradict", weight: 0.8, summary: "Live CoinGecko figure is below the claimed threshold.", citations: [cite] };
            }
            if (wantsBelow && nums.some((n) => target > n)) {
              return { stance: "contradict", weight: 0.8, summary: "Live CoinGecko figure is above the claimed threshold.", citations: [cite] };
            }
            const clash = nums.every((n) => numericConflict(n, p.usd) && (p.usd_market_cap ? numericConflict(n, p.usd_market_cap) : true));
            if (clash && (aboutMcap || aboutPrice || nums.some((n) => n > 10))) {
              return { stance: "contradict", weight: 0.7, summary: "Claimed figure disagrees with live CoinGecko market data.", citations: [cite] };
            }
            if (!clash) return { stance: "support", weight: 0.7, summary: "Claimed figure is consistent with live market data.", citations: [cite] };
          }
          return { stance: "support", weight: 0.45, summary: "Token exists and is live on CoinGecko.", citations: [cite] };
        } catch {
          try {
            const query = aliasId || (s.entities.find((e) => e.length > 2 && !/^\d+$/.test(e)) || s.text);
            const fallback = await paprikaQuote(aliasId || "", query);
            usedPaprika = true;
            const cite: Citation = {
              title: fallback.name + (fallback.symbol ? " (" + fallback.symbol.toUpperCase() + ")" : "") + " — live market data",
              url: "https://coinpaprika.com/coin/" + fallback.id + "/",
              snippet: "CoinPaprika live price $" + Math.round(fallback.usd).toLocaleString()
                + (fallback.mcap ? ", mcap $" + Math.round(fallback.mcap).toLocaleString() : "")
                + ". CoinGecko did not answer this request.",
            };
            const nums = extractNumbers(s.text).filter((n) => n >= 1);
            const aboutMcap = /market cap|mcap/i.test(s.text);
            const aboutSupply = /\b(circulating supply|supply)\b/i.test(s.text) && !/\b(price|trades|trading|market cap|mcap)\b/i.test(s.text);
            if (aboutSupply) return neutral("CoinPaprika fallback has price and market cap, but no circulating supply.");
            if (nums.length) {
              const target = aboutMcap && fallback.mcap ? fallback.mcap : fallback.usd;
              const wantsAbove = /\b(above|over|greater than|more than)\b/i.test(s.text);
              const wantsBelow = /\b(below|under|less than)\b/i.test(s.text);
              if (wantsAbove && nums.some((n) => target < n)) {
                return { stance: "contradict", weight: 0.8, summary: "Live CoinPaprika figure is below the claimed threshold.", citations: [cite] };
              }
              if (wantsBelow && nums.some((n) => target > n)) {
                return { stance: "contradict", weight: 0.8, summary: "Live CoinPaprika figure is above the claimed threshold.", citations: [cite] };
              }
            }
            return { stance: "support", weight: 0.45, summary: "Token exists and is live on CoinPaprika.", citations: [cite] };
          } catch {
            lookupFailed = true;
            return neutral("CoinGecko lookup unavailable, and the CoinPaprika fallback also failed.");
          }
        }
      }));
      if (usedPaprika) route = "api.coinpaprika.com tickers, after CoinGecko did not answer";
      return {
        id: this.id, label: this.label, routeKind: this.routeKind, route, ok: !lookupFailed || usedPaprika, latencyMs: stop(), evidence, status: lookupFailed && !usedPaprika ? "failed" : "ok", auth: "none",
        attempts: lookupFailed || usedPaprika ? 2 : 1,
        note: lookupFailed && !usedPaprika
          ? "CoinGecko and the CoinPaprika fallback both failed. The claim was left neutral rather than guessed."
          : usedPaprika
            ? "CoinGecko did not answer. The market figure came from CoinPaprika, which is a public source, not a Bittensor subnet."
            : usedStaleQuote
              ? "CoinGecko rate-limited this request. The figure is the last successful quote, not a fresh tick."
              : undefined,
      };
    } catch (e) {
      return { id: this.id, label: this.label, routeKind: this.routeKind, route, ok: false, latencyMs: stop(), evidence: [], status: "failed", error: String(e) };
    }
  },
};

// ---------- SN19 blockmachine RPC: keyless subnet commodity, with Finney fallback ----------

const sn19: Worker = {
  id: "sn19", label: "SN19 blockmachine RPC", routeKind: "bittensor-subnet", netuid: 19,
  available: () => true,
  async run(subs) {
    const stop = timed();
    try {
      const directory = await getLiveSubnetDirectory();
      const sn19Answered = directory.serve.netuid === 19;
      const servedBy = sn19Answered ? "SN19 blockmachine RPC" : "Finney fallback RPC";
      const evidence = subs.map((s) => {
        const checked = chainEvidence(s.text, directory.subnets, directory.block, servedBy);
        // A live subnet name does not prove that a named model is stored there.
        if (hippiusQueryFor(s.text) && checked.stance === "support") {
          return neutral("SN19 confirmed the directory read. Whether the named model is stored is checked by the Hippius index.");
        }
        return checked;
      });
      return {
        id: sn19Answered ? "sn19" : "finney",
        label: sn19Answered ? "SN19 blockmachine RPC" : "Finney RPC fallback",
        routeKind: sn19Answered ? "bittensor-subnet" : "bittensor-chain",
        route: directory.serve.host + " subnetInfo_getAllDynamicInfo",
        ok: true, latencyMs: stop(), evidence, status: "ok", auth: "none",
        netuid: sn19Answered ? 19 : undefined,
        note: sn19Answered
          ? (directory.cached
            ? "SN19 served this directory read within the last 60 seconds. The identity fact is chain state returned by the subnet RPC."
            : "SN19 served this directory read. The identity fact is chain state returned by the subnet RPC.")
          : "SN19 did not answer. The Opentensor Finney fallback served the read, so this run is not counted as a subnet integration.",
      };
    } catch (e) {
      return {
        id: this.id, label: this.label, routeKind: this.routeKind, route: "rpc.blockmachine.io subnetInfo_getAllDynamicInfo",
        ok: false, latencyMs: stop(), evidence: [], status: "failed", netuid: 19,
        error: e instanceof Error ? e.message : String(e),
      };
    }
  },
};

const sn19Evm: Worker = {
  id: "sn19-evm", label: "SN19 Base and Ethereum RPC", routeKind: "bittensor-subnet", netuid: 19,
  available: () => true,
  async run(subs) {
    const stop = timed();
    const checks = subs.map((s) => evmCheckFor(s.text));
    if (!checks.some(Boolean)) {
      return {
        id: this.id, label: this.label, routeKind: this.routeKind, route: "rpc-base.blockmachine.io / rpc-eth.blockmachine.io",
        ok: false, latencyMs: 0, evidence: [], status: "skipped", auth: "none", netuid: 19,
        note: "No Base or Ethereum claim to check. SN19 EVM RPC was not called.",
      };
    }
    try {
      const hosts = new Set<string>();
      const evidence = await Promise.all(subs.map(async (s, index): Promise<WorkerEvidence> => {
        const check = checks[index];
        if (!check) return neutral("No Base or Ethereum check in this sub-claim.");
        if (check.kind === "chain-id") {
          const { result, serve } = await evmRpc(check.chain, "eth_chainId");
          hosts.add(serve.host);
          const live = parseInt(String(result), 16);
          const cite: Citation = {
            title: check.chain + " chain id via SN19",
            url: serve.endpoint,
            snippet: "eth_chainId returned " + live + " from " + serve.host,
          };
          if (check.claimedChainId === live) {
            return { stance: "support", weight: 0.85, summary: "SN19 " + check.chain + " RPC returned chain id " + live + ".", citations: [cite] };
          }
          return { stance: "contradict", weight: 0.85, summary: "SN19 " + check.chain + " RPC returned chain id " + live + ", not " + check.claimedChainId + ".", citations: [cite] };
        }
        const address = check.address!;
        const code = await evmRpc(check.chain, "eth_getCode", [address, "latest"]);
        hosts.add(code.serve.host);
        const raw = String(code.result || "0x");
        const bytes = Math.max(0, (raw.length - 2) / 2);
        const cite: Citation = {
          title: (check.token || address) + " on " + check.chain + " via SN19",
          url: code.serve.endpoint,
          snippet: "eth_getCode returned " + bytes + " bytes for " + address + " from " + code.serve.host,
        };
        const expectsDeployed = /\b(deployed|exists|has code|contract)\b/i.test(s.text) || check.kind === "token";
        const expectsMissing = /\b(not deployed|no contract|undeployed)\b/i.test(s.text);
        if (expectsMissing) {
          return bytes === 0
            ? { stance: "support", weight: 0.8, summary: "SN19 RPC found no contract code at " + address + ".", citations: [cite] }
            : { stance: "contradict", weight: 0.8, summary: "SN19 RPC found contract code at " + address + ".", citations: [cite] };
        }
        if (expectsDeployed || check.kind === "contract") {
          if (bytes > 0) return { stance: "support", weight: 0.8, summary: "SN19 RPC found contract code at " + address + " on " + check.chain + ".", citations: [cite] };
          return { stance: "contradict", weight: 0.75, summary: "SN19 RPC found no contract code at " + address + " on " + check.chain + ".", citations: [cite] };
        }
        return neutral("SN19 RPC read " + address + ", but the claim did not state a checkable deployment fact.");
      }));
      const host = [...hosts].join(" + ") || "rpc-base.blockmachine.io";
      return {
        id: this.id, label: this.label, routeKind: "bittensor-subnet", route: host + " eth_chainId / eth_getCode",
        ok: true, latencyMs: stop(), evidence, status: "ok", auth: "none", netuid: 19,
        note: "SN19 served this Base or Ethereum read. Expected chain ids are Ethereum 1 and Base " + EXPECTED_CHAIN_ID.base + ".",
      };
    } catch (e) {
      return {
        id: this.id, label: this.label, routeKind: this.routeKind,
        route: "rpc-base.blockmachine.io / rpc-eth.blockmachine.io",
        ok: false, latencyMs: stop(), evidence: [], status: /timeout|aborted/i.test(String(e)) ? "timeout" : "failed",
        netuid: 19, error: e instanceof Error ? e.message : String(e),
        note: "SN19 EVM RPC did not answer. No public RPC was substituted and labelled as SN19.",
      };
    }
  },
};

const hippius: Worker = {
  id: "sn75", label: "SN75 Hippius model index", routeKind: "bittensor-subnet", netuid: 75,
  available: () => true,
  async run(subs) {
    const stop = timed();
    const queries = subs.map((s) => hippiusQueryFor(s.text));
    if (!queries.some(Boolean)) {
      return {
        id: this.id, label: this.label, routeKind: this.routeKind, route: "api.hippius.com/api/models",
        ok: false, latencyMs: 0, evidence: [], status: "skipped", auth: "none", netuid: 75,
        note: "No Hippius model claim to check. The public index was not called.",
      };
    }
    try {
      const evidence = await Promise.all(subs.map(async (s, index): Promise<WorkerEvidence> => {
        const query = queries[index];
        if (!query) return neutral("No Hippius model named in this sub-claim.");
        // The public index matches repo names. A qualified id such as archive/Qwen3-0.6B returns no rows.
        const repoQuery = query.model.includes("/") ? query.model.split("/").pop()! : query.model;
        const search = await safeJson("https://api.hippius.com/api/models/?page_size=20&q=" + encodeURIComponent(repoQuery), undefined, 6000);
        const rows = (search?.results || []) as { project: string; repo: string; parameter_count?: number | null; status?: string }[];
        const hit = rows.find((row) => (row.project + "/" + row.repo) === query.model)
          || rows.find((row) => row.repo === query.model)
          || rows.find((row) => modelMatches(query.model, row.project, row.repo));
        if (!hit) {
          return {
            stance: "contradict", weight: 0.8,
            summary: "The public Hippius index has no model matching " + query.model + ".",
            citations: [{ title: "Hippius model index", url: "https://hub.hippius.com/", snippet: "Search q=" + query.model + " returned " + (search?.total ?? 0) + " records." }],
          };
        }
        const modelId = hit.project + "/" + hit.repo;
        let license = "";
        let parameters = typeof hit.parameter_count === "number" ? hit.parameter_count : null;
        try {
          const card = await safeJson("https://hub.hippius.com/api/models/" + modelId, undefined, 6000);
          license = String(card?.cardData?.license || "").toLowerCase();
          if (typeof card?.safetensors?.total === "number") parameters = card.safetensors.total;
        } catch {
          // The index hit is enough to confirm storage. Card fields are optional.
        }
        const cite: Citation = {
          title: modelId + " — Hippius SN75 index",
          url: "https://hub.hippius.com/" + modelId,
          snippet: "Indexed on Hippius" + (parameters != null ? ", " + parameters.toLocaleString() + " parameters" : "") + (license ? ", license " + license : "") + ".",
        };
        if (query.parameterCount != null && parameters != null && query.parameterCount !== parameters) {
          return { stance: "contradict", weight: 0.85, summary: "Hippius lists " + modelId + " with " + parameters + " parameters, not " + query.parameterCount + ".", citations: [cite] };
        }
        if (query.license && license && query.license !== license) {
          return { stance: "contradict", weight: 0.8, summary: "Hippius lists " + modelId + " under license " + license + ", not " + query.license + ".", citations: [cite] };
        }
        return { stance: "support", weight: 0.85, summary: "The public Hippius index lists " + modelId + " as stored.", citations: [cite] };
      }));
      return {
        id: this.id, label: this.label, routeKind: this.routeKind, route: "api.hippius.com/api/models + hub.hippius.com model card",
        ok: true, latencyMs: stop(), evidence, status: "ok", auth: "none", netuid: 75,
        note: "SN75 Hippius answered from its public model index. This checks storage records, not model quality.",
      };
    } catch (e) {
      return {
        id: this.id, label: this.label, routeKind: this.routeKind, route: "api.hippius.com/api/models",
        ok: false, latencyMs: stop(), evidence: [], status: /timeout|aborted/i.test(String(e)) ? "timeout" : "failed",
        netuid: 75, error: e instanceof Error ? e.message : String(e),
      };
    }
  },
};

// ---------- Bittensor subnet adapters (BYOK or optional server env; never keyless inference) ----------

async function llmClassify(baseUrl: string, apiKey: string, model: string, claims: SubClaim[]): Promise<WorkerEvidence[]> {
  const sys = "You are a strict fact-verifier. Given numbered claims, respond with compact JSON only: " +
    '{"results":[{"index":0,"stance":"support|contradict|neutral","confidence":0..1,"reason":"short"}]}. ' +
    "Use neutral when you lack grounds. Never invent citations.";
  const user = claims.map((s) => s.index + ". " + s.text).join("\n");
  const data = await safeJson(baseUrl, {
    method: "POST",
    headers: { "content-type": "application/json", Authorization: "Bearer " + apiKey },
    body: JSON.stringify({
      model,
      messages: [{ role: "system", content: sys }, { role: "user", content: user }],
      temperature: 0,
      max_tokens: 500,
    }),
  }, 12000);
  const txt: string = data?.choices?.[0]?.message?.content || "";
  const match = txt.match(/\{[\s\S]*\}/);
  const parsed = match ? JSON.parse(match[0]) : { results: [] };
  const rows: any[] = Array.isArray(parsed.results) ? parsed.results : [];
  return claims.map((s) => {
    const row = rows.find((r) => Number(r.index) === s.index) || {};
    const stance = ["support", "contradict", "neutral"].includes(row.stance) ? row.stance : "neutral";
    return {
      stance,
      weight: stance === "neutral" ? 0.1 : Math.min(0.9, Number(row.confidence) || 0.5),
      summary: String(row.reason || "Subnet model assessment; no independent citation returned.").slice(0, 200),
      citations: [],
    };
  });
}

async function pickChutesModel(): Promise<string> {
  if (process.env.CHUTES_MODEL) return process.env.CHUTES_MODEL;
  try {
    const data = await safeJson("https://llm.chutes.ai/v1/models", undefined, 5000);
    const ids: string[] = (data?.data || []).map((m: any) => m.id).filter(Boolean);
    return ids.find((id) => /gemma-4-26B|Qwen3.5-9B|gpt-oss-20b/i.test(id)) || ids[0] || "google/gemma-4-26B-A4B-it-TEE";
  } catch {
    return "google/gemma-4-26B-A4B-it-TEE";
  }
}

function subnetWorker(opts: {
  id: keyof WorkerContext["keys"];
  label: string;
  netuid: number;
  route: string;
  runKeyed: (subs: SubClaim[], key: string) => Promise<{ evidence: WorkerEvidence[]; route: string; note?: string }>;
}): Worker {
  const worker: Worker = {
    id: opts.id,
    label: opts.label,
    routeKind: "bittensor-subnet",
    netuid: opts.netuid,
    available: (ctx) => !!keyFor(ctx, opts.id),
    async run(subs, ctx) {
      const key = keyFor(ctx, opts.id);
      const auth = authFor(ctx, opts.id);
      if (!key) {
        return skipped(worker, opts.route, "No API key on this request. Subnet inference/search did not run.", "none");
      }
      const stop = timed();
      try {
        const { value, attempts } = await withRetry(() => opts.runKeyed(subs, key));
        return {
          id: worker.id, label: worker.label, routeKind: worker.routeKind, route: value.route,
          ok: true, latencyMs: stop(), evidence: value.evidence, status: "ok", auth, attempts,
          note: value.note, netuid: opts.netuid,
        };
      } catch (e) {
        const message = redactSecrets(e instanceof Error ? e.message : String(e), ctx?.keys);
        return {
          id: worker.id, label: worker.label, routeKind: worker.routeKind, route: opts.route,
          ok: false, latencyMs: stop(), evidence: [],
          status: /timeout|aborted/i.test(message) ? "timeout" : "failed",
          error: message, auth, attempts: 2, netuid: opts.netuid,
        };
      }
    },
  };
  return worker;
}

const chutes = subnetWorker({
  id: "chutes",
  label: "Chutes — Bittensor SN64",
  netuid: 64,
  route: "Bittensor SN64 Chutes (llm.chutes.ai)",
  async runKeyed(subs, key) {
    const model = await pickChutesModel();
    const evidence = await llmClassify("https://llm.chutes.ai/v1/chat/completions", key, model, subs);
    return { evidence, route: "Bittensor SN64 Chutes chat/completions · " + model, note: "Model assessment from Chutes; citations are not invented." };
  },
});

const desearch = subnetWorker({
  id: "desearch",
  label: "Desearch — Bittensor SN22",
  netuid: 22,
  route: "Bittensor SN22 Desearch (api.desearch.ai/search)",
  async runKeyed(subs, key) {
    const evidence = await Promise.all(subs.map(async (s): Promise<WorkerEvidence> => {
      try {
        const data = await safeJson("https://api.desearch.ai/search", {
          method: "POST",
          headers: { "content-type": "application/json", Authorization: key },
          body: JSON.stringify({ query: s.text, count: 5, summary: true }),
        }, 12000);
        const results = data?.results || data?.search_results || [];
        const cites: Citation[] = results.slice(0, 3).map((r: any) => ({
          title: r.title || "Desearch result",
          url: r.url || r.link || "",
          snippet: (r.snippet || r.description || r.text || "").slice(0, 200),
        }));
        const summaryText = data?.summary?.text || "";
        const corpus = [summaryText, ...cites.map((c) => c.title + " " + (c.snippet || ""))].join(" ");
        if (!corpus.trim()) return neutral("Desearch returned no usable results.");
        return stanceFromText(s.text, corpus, cites.filter((c) => c.url));
      } catch {
        return neutral("Desearch subnet returned no result for this sub-claim.");
      }
    }));
    return { evidence, route: "Bittensor SN22 Desearch POST /search" };
  },
});

const sybil = subnetWorker({
  id: "sybil",
  label: "Sybil on Targon — Bittensor SN4",
  netuid: 4,
  route: "Bittensor SN4 Targon via Sybil (api.hub.sybil.com)",
  async runKeyed(subs, key) {
    const model = process.env.SYBIL_MODEL || "openai/gpt-oss-20b";
    const evidence = await llmClassify("https://api.hub.sybil.com/v1/chat/completions", key, model, subs);
    return {
      evidence,
      route: "Bittensor SN4 Targon via Sybil chat/completions · " + model,
      note: "Sybil documents that inference is free only until 1 Jan 2027; a key is still required.",
    };
  },
});

const kitani = subnetWorker({
  id: "kitani",
  label: "Kitani — Bittensor SN132",
  netuid: 132,
  route: "Bittensor SN132 Kitani (api.kitani.ai)",
  async runKeyed(subs, key) {
    const model = process.env.KITANI_MODEL || "qwen/qwen4-35b-a3b";
    const evidence = await llmClassify("https://api.kitani.ai/v1/chat/completions", key, model, subs);
    return { evidence, route: "Bittensor SN132 Kitani chat/completions · " + model };
  },
});

const corcel: Worker = {
  id: "corcel",
  label: "Corcel gateway",
  routeKind: "unconfirmed-gateway",
  available: (ctx) => !!keyFor(ctx, "corcel"),
  async run(subs, ctx) {
    const key = keyFor(ctx, "corcel");
    const auth = authFor(ctx, "corcel");
    const route = "Corcel API gateway (api.corcel.io) — subnet mapping not confirmed live";
    if (!key) return skipped(corcel, route, "No Corcel key on this request. Gateway did not run.");
    const stop = timed();
    try {
      const model = process.env.CORCEL_MODEL || "gpt-4o";
      const { value, attempts } = await withRetry(() => llmClassify("https://api.corcel.io/v1/chat/completions", key, model, subs));
      return {
        id: corcel.id, label: corcel.label, routeKind: corcel.routeKind, route,
        ok: true, latencyMs: stop(), evidence: value, status: "ok", auth, attempts,
        note: "Corcel is a gateway. The live directory currently names SN18 as Zeus, so this run is not labelled SN18.",
      };
    } catch (e) {
      const message = redactSecrets(e instanceof Error ? e.message : String(e), ctx?.keys);
      return {
        id: corcel.id, label: corcel.label, routeKind: corcel.routeKind, route,
        ok: false, latencyMs: stop(), evidence: [], status: /timeout|aborted/i.test(message) ? "timeout" : "failed",
        error: message, auth, attempts: 2,
      };
    }
  },
};

export const ALL_WORKERS: Worker[] = [chutes, desearch, sybil, kitani, corcel, sn19, sn19Evm, hippius, wikipedia, crossref, coingecko];

export function activeWorkers(ctx?: WorkerContext): Worker[] {
  return ALL_WORKERS.filter((w) => w.available(ctx));
}

export function workerCatalog(ctx?: WorkerContext) {
  return ALL_WORKERS.map((w) => ({
    id: w.id,
    label: w.label,
    routeKind: w.routeKind,
    netuid: w.netuid,
    available: w.available(ctx),
  }));
}
