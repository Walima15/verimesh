import "server-only";
import type { SubClaim, Worker, WorkerResult, WorkerEvidence, Citation } from "./types";
import { extractNumbers, numericConflict } from "./nlp";
import { stanceFromText } from "./evidence";

const UA = "VeriMesh/0.1 (Bittensor Hackathon; +https://github.com/Walima15/verimesh)";

async function safeJson(url: string, init?: RequestInit, timeout = 8000): Promise<any> {
  const res = await fetch(url, {
    ...init,
    headers: { "user-agent": UA, accept: "application/json", ...(init?.headers || {}) },
    signal: AbortSignal.timeout(timeout),
  });
  if (!res.ok) throw new Error("HTTP " + res.status);
  return res.json();
}

function neutral(summary: string): WorkerEvidence {
  return { stance: "neutral", weight: 0, summary, citations: [] };
}

function timed() {
  const start = Date.now();
  return () => Date.now() - start;
}

// ---------- Public-source workers (free, no key) ----------

const wikipedia: Worker = {
  id: "wikipedia", label: "Wikipedia Knowledge Graph", routeKind: "public-source",
  available: () => true,
  async run(subs) {
    const stop = timed();
    const route = "en.wikipedia.org REST summary";
    try {
      const evidence = await Promise.all(subs.map(async (s): Promise<WorkerEvidence> => {
        const q = s.entities[0] || s.text.split(/\s+/).slice(0, 4).join(" ");
        if (!q) return neutral("No queryable entity.");
        try {
          const search = await safeJson(
            "https://en.wikipedia.org/w/rest.php/v1/search/page?limit=1&q=" + encodeURIComponent(q)
          );
          const page = search?.pages?.[0];
          if (!page) return neutral("No Wikipedia page for '" + q + "'.");
          const sum = await safeJson(
            "https://en.wikipedia.org/api/rest_v1/page/summary/" + encodeURIComponent(page.key)
          );
          const extract = (sum?.extract || page.excerpt || "") as string;
          const cite: Citation = {
            title: sum?.title || page.title,
            url: sum?.content_urls?.desktop?.page || ("https://en.wikipedia.org/wiki/" + encodeURIComponent(page.key)),
            snippet: extract.slice(0, 220),
          };
          return stanceFromText(s.text, extract, [cite]);
        } catch {
          return neutral("Wikipedia lookup unavailable for '" + q + "'.");
        }
      }));
      return { id: this.id, label: this.label, routeKind: this.routeKind, route, ok: true, latencyMs: stop(), evidence };
    } catch (e) {
      return { id: this.id, label: this.label, routeKind: this.routeKind, route, ok: false, latencyMs: stop(), evidence: [], error: String(e) };
    }
  },
};

const crossref: Worker = {
  id: "crossref", label: "Crossref Scholarly Index", routeKind: "public-source",
  available: () => true,
  async run(subs) {
    const stop = timed();
    const route = "api.crossref.org works";
    try {
      const evidence = await Promise.all(subs.map(async (s): Promise<WorkerEvidence> => {
        const q = s.text.slice(0, 120);
        try {
          const data = await safeJson("https://api.crossref.org/works?rows=2&select=title,DOI,abstract,container-title&query=" + encodeURIComponent(q));
          const items = data?.message?.items || [];
          if (!items.length) return neutral("No scholarly works matched.");
          const cites: Citation[] = items.map((it: any) => ({
            title: Array.isArray(it.title) ? it.title[0] : (it.title || "Untitled work"),
            url: it.DOI ? "https://doi.org/" + it.DOI : "https://search.crossref.org",
            snippet: (Array.isArray(it["container-title"]) ? it["container-title"][0] : "") || "",
          }));
          const corpus = items.map((it: any) => [Array.isArray(it.title) ? it.title[0] : it.title, it.abstract].filter(Boolean).join(" ")).join(" ");
          const ev = stanceFromText(s.text, corpus, cites);
          // Scholarly signal is corroborative-only; never flip to contradiction on abstract polarity noise.
          if (ev.stance === "contradict") return { ...ev, stance: "neutral", weight: 0.1, summary: "Related scholarly works found; no clear contradiction." };
          return ev;
        } catch {
          return neutral("Crossref lookup unavailable.");
        }
      }));
      return { id: this.id, label: this.label, routeKind: this.routeKind, route, ok: true, latencyMs: stop(), evidence };
    } catch (e) {
      return { id: this.id, label: this.label, routeKind: this.routeKind, route, ok: false, latencyMs: stop(), evidence: [], error: String(e) };
    }
  },
};

const coingecko: Worker = {
  id: "coingecko", label: "CoinGecko Market Check", routeKind: "public-source",
  available: () => true,
  async run(subs) {
    const stop = timed();
    const route = "api.coingecko.com v3";
    try {
      let list: any[] | null = null;
      const evidence = await Promise.all(subs.map(async (s): Promise<WorkerEvidence> => {
        if (s.kind !== "crypto") return neutral("Not a market/crypto claim.");
        try {
          if (!list) list = await safeJson("https://api.coingecko.com/api/v3/coins/list");
          const low = s.text.toLowerCase();
          const coin = (list || []).find((c: any) =>
            low.includes((" " + c.name + " ").toLowerCase()) ||
            new RegExp("\\b" + c.symbol.toLowerCase() + "\\b").test(low) && c.symbol.length > 2
          );
          if (!coin) return neutral("No listed token matched the claim.");
          const price = await safeJson("https://api.coingecko.com/api/v3/simple/price?vs_currencies=usd&include_market_cap=true&ids=" + coin.id);
          const p = price?.[coin.id];
          if (!p) return neutral("Token '" + coin.id + "' found but no live market data.");
          const cite: Citation = {
            title: coin.name + " (" + coin.symbol.toUpperCase() + ") — live market data",
            url: "https://www.coingecko.com/en/coins/" + coin.id,
            snippet: "Live price $" + p.usd + (p.usd_market_cap ? ", mcap $" + Math.round(p.usd_market_cap).toLocaleString() : ""),
          };
          const nums = extractNumbers(s.text);
          if (nums.length) {
            const clash = nums.every((n) => numericConflict(n, p.usd) && (p.usd_market_cap ? numericConflict(n, p.usd_market_cap) : true));
            if (clash) return { stance: "contradict", weight: 0.7, summary: "Claimed figure disagrees with live CoinGecko market data.", citations: [cite] };
            return { stance: "support", weight: 0.7, summary: "Claimed figure is consistent with live market data.", citations: [cite] };
          }
          return { stance: "support", weight: 0.55, summary: "Token exists and is live on CoinGecko.", citations: [cite] };
        } catch {
          return neutral("CoinGecko lookup unavailable (rate limit or offline).");
        }
      }));
      return { id: this.id, label: this.label, routeKind: this.routeKind, route, ok: true, latencyMs: stop(), evidence };
    } catch (e) {
      return { id: this.id, label: this.label, routeKind: this.routeKind, route, ok: false, latencyMs: stop(), evidence: [], error: String(e) };
    }
  },
};

// ---------- Bittensor subnet adapters (activate when env keys present) ----------

const desearch: Worker = {
  id: "desearch", label: "Desearch — Bittensor SN22", routeKind: "bittensor-subnet",
  available: () => !!process.env.DESEARCH_API_KEY,
  async run(subs) {
    const stop = timed();
    const route = "Bittensor SN22 Desearch (api.desearch.ai)";
    try {
      const evidence = await Promise.all(subs.map(async (s): Promise<WorkerEvidence> => {
        try {
          const data = await safeJson("https://api.desearch.ai/desearch/ai/search", {
            method: "POST",
            headers: { "content-type": "application/json", Authorization: process.env.DESEARCH_API_KEY as string },
            body: JSON.stringify({ prompt: s.text, tools: ["web"], count: 3 }),
          }, 15000);
          const results = data?.search_results || data?.results || [];
          const cites: Citation[] = results.slice(0, 3).map((r: any) => ({ title: r.title || "Desearch result", url: r.url || r.link || "", snippet: (r.snippet || r.description || "").slice(0, 200) }));
          const corpus = cites.map((c) => c.title + " " + (c.snippet || "")).join(" ");
          return stanceFromText(s.text, corpus, cites.filter((c) => c.url));
        } catch {
          return neutral("Desearch subnet returned no result.");
        }
      }));
      return { id: this.id, label: this.label, routeKind: this.routeKind, route, ok: true, latencyMs: stop(), evidence };
    } catch (e) {
      return { id: this.id, label: this.label, routeKind: this.routeKind, route, ok: false, latencyMs: stop(), evidence: [], error: String(e) };
    }
  },
};

async function llmClassify(baseUrl: string, apiKey: string, model: string, claim: string): Promise<WorkerEvidence> {
  const sys = "You are a strict fact-verifier. Given a claim, respond with a compact JSON object " +
    '{"stance":"support|contradict|neutral","confidence":0..1,"reason":"short"}. ' +
    "Use 'neutral' when you lack grounds. Never invent citations.";
  const data = await safeJson(baseUrl, {
    method: "POST",
    headers: { "content-type": "application/json", Authorization: "Bearer " + apiKey },
    body: JSON.stringify({ model, messages: [{ role: "system", content: sys }, { role: "user", content: "Claim: " + claim }], temperature: 0, max_tokens: 160 }),
  }, 20000);
  const txt: string = data?.choices?.[0]?.message?.content || "";
  const match = txt.match(/\{[\s\S]*\}/);
  const parsed = match ? JSON.parse(match[0]) : { stance: "neutral", confidence: 0, reason: "unparseable" };
  const stance = ["support", "contradict", "neutral"].includes(parsed.stance) ? parsed.stance : "neutral";
  return { stance, weight: stance === "neutral" ? 0.1 : Math.min(0.95, Number(parsed.confidence) || 0.5), summary: String(parsed.reason || "LLM assessment").slice(0, 200), citations: [] };
}

const chutes: Worker = {
  id: "chutes", label: "Chutes — Bittensor SN64", routeKind: "bittensor-subnet",
  available: () => !!process.env.CHUTES_API_KEY,
  async run(subs) {
    const stop = timed();
    const route = "Bittensor SN64 Chutes (llm.chutes.ai)";
    try {
      const model = process.env.CHUTES_MODEL || "deepseek-ai/DeepSeek-V3";
      const evidence = await Promise.all(subs.map(async (s): Promise<WorkerEvidence> => {
        try { return await llmClassify("https://llm.chutes.ai/v1/chat/completions", process.env.CHUTES_API_KEY as string, model, s.text); }
        catch { return neutral("Chutes subnet inference unavailable."); }
      }));
      return { id: this.id, label: this.label, routeKind: this.routeKind, route, ok: true, latencyMs: stop(), evidence };
    } catch (e) {
      return { id: this.id, label: this.label, routeKind: this.routeKind, route, ok: false, latencyMs: stop(), evidence: [], error: String(e) };
    }
  },
};

const corcel: Worker = {
  id: "corcel", label: "Corcel — Bittensor SN18", routeKind: "bittensor-subnet",
  available: () => !!process.env.CORCEL_API_KEY,
  async run(subs) {
    const stop = timed();
    const route = "Bittensor SN18 Cortex via Corcel (api.corcel.io)";
    try {
      const model = process.env.CORCEL_MODEL || "gpt-4o";
      const evidence = await Promise.all(subs.map(async (s): Promise<WorkerEvidence> => {
        try { return await llmClassify("https://api.corcel.io/v1/chat/completions", process.env.CORCEL_API_KEY as string, model, s.text); }
        catch { return neutral("Corcel subnet inference unavailable."); }
      }));
      return { id: this.id, label: this.label, routeKind: this.routeKind, route, ok: true, latencyMs: stop(), evidence };
    } catch (e) {
      return { id: this.id, label: this.label, routeKind: this.routeKind, route, ok: false, latencyMs: stop(), evidence: [], error: String(e) };
    }
  },
};

export const ALL_WORKERS: Worker[] = [chutes, corcel, desearch, wikipedia, crossref, coingecko];

export function activeWorkers(): Worker[] {
  return ALL_WORKERS.filter((w) => w.available());
}

