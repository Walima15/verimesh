#!/usr/bin/env node
/**
 * Run the labelled claim set against a live VeriMesh server and write measured results.
 * Usage: node scripts/run-benchmark.mjs [baseUrl]
 */
import { writeFile } from "node:fs/promises";

const base = process.argv[2] || "http://127.0.0.1:3100";

const claims = [
  { id: "sci-water", expect: "supported", claim: "Water boils at 100 degrees Celsius at standard atmospheric pressure." },
  { id: "sci-einstein", expect: "supported", claim: "Einstein published the special theory of relativity in 1905." },
  { id: "sci-false-boil", expect: "contradicted", claim: "Water boils at 50 degrees Celsius at standard atmospheric pressure." },
  { id: "btc-false", expect: "contradicted", claim: "Bitcoin trades above $1,000,000 USD." },
  { id: "tao-trillion", expect: "contradicted", claim: "TAO has a market cap above 1 trillion dollars." },
  { id: "tao-exists", expect: "supported", claim: "Bittensor's native token is TAO." },
  { id: "sn64-chutes", expect: "supported", claim: "Bittensor subnet 64 is Chutes." },
  { id: "sn22-desearch", expect: "supported", claim: "Bittensor subnet 22 is Desearch." },
  { id: "sn4-targon", expect: "supported", claim: "Bittensor subnet 4 is Targon." },
  { id: "sn18-zeus", expect: "supported", claim: "Bittensor subnet 18 is Zeus." },
  { id: "sn19-blockmachine", expect: "supported", claim: "Bittensor subnet 19 is blockmachine." },
  { id: "sn132-kitani", expect: "supported", claim: "Bittensor subnet 132 is kitani." },
  { id: "sn19-not-chutes", expect: "contradicted", claim: "Bittensor subnet 19 is Chutes." },
  { id: "sn18-not-corcel", expect: "contradicted", claim: "Bittensor subnet 18 is Corcel." },
  { id: "sn64-not-desearch", expect: "contradicted", claim: "Bittensor subnet 64 is Desearch." },
  { id: "bt-network", expect: "supported", claim: "Bittensor is a decentralized machine learning network." },
  { id: "unknown", expect: "unverified", claim: "The lost city of Zorathia was founded in 1204 by Queen Melisande of the Glass Sea." },
  { id: "base-chain-id", expect: "supported", claim: "Base chain id is 8453." },
  { id: "base-chain-id-wrong", expect: "contradicted", claim: "Base chain id is 1." },
  { id: "usdc-base", expect: "supported", claim: "USDC is deployed on Base." },
  { id: "hippius-qwen", expect: "supported", claim: "Hippius SN75 stores the model archive/Qwen3-0.6B." },
  { id: "hippius-missing", expect: "contradicted", claim: "Hippius SN75 stores the model not-a-real-model-zz9." },
];

function family(verdict) {
  if (verdict === "Contested") return "contradicted";
  if (verdict === "Verified" || verdict === "Partially Supported") return "supported";
  return "unverified";
}

function median(nums) {
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
}

const rows = [];
const subnetIds = new Set();
const subnetNetuids = new Set();

for (const item of claims) {
  const started = Date.now();
  const res = await fetch(base + "/api/verify", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ claim: item.claim }),
  });
  const report = await res.json();
  if (!res.ok) throw new Error(item.id + ": " + (report.error || res.status));
  const got = family(report.verdict);
  const pass = got === item.expect;
  for (const id of report.subnetWorkersRan || []) subnetIds.add(id);
  for (const netuid of report.subnetNetuidsRan || []) subnetNetuids.add(netuid);
  rows.push({
    id: item.id,
    claim: item.claim,
    expect: item.expect,
    verdict: report.verdict,
    confidence: report.confidence,
    pass,
    elapsedMs: report.elapsedMs ?? (Date.now() - started),
    subnetWorkersRan: report.subnetWorkersRan || [],
    subnetNetuidsRan: report.subnetNetuidsRan || [],
    routesUsed: report.routesUsed || [],
    citations: (report.citations || []).map((c) => c.title),
  });
  console.log((pass ? "PASS" : "FAIL") + " " + item.id + " -> " + report.verdict + " " + report.confidence + "%");
  await new Promise((resolve) => setTimeout(resolve, 2500));
}

const passed = rows.filter((r) => r.pass).length;
const out = {
  measuredAt: new Date().toISOString(),
  mode: "keyless-live",
  claims: rows.length,
  passed,
  failed: rows.length - passed,
  medianLatencyMs: median(rows.map((r) => r.elapsedMs)),
  subnetWorkersRan: [...subnetIds],
  subnetNetuidsRan: [...subnetNetuids],
  rows,
  notes: [
    "Measured against a local VeriMesh server with no subnet API keys.",
    "The runner waits 2.5 seconds between claims so free public APIs are not burst-limited.",
    "Pass means the verdict family matched the label: supported = Verified or Partially Supported; contradicted = Contested; unverified = Unverified.",
    subnetIds.size
      ? "Keyless subnet workers that answered: " + [...subnetIds].join(", ") + ". Distinct netuids: " + ([...subnetNetuids].map((n) => "SN" + n).join(", ") || "none") + ". A Finney fallback is not counted."
      : "No Bittensor subnet worker answered in this keyless measurement. A Finney fallback is chain provenance, not a subnet integration.",
  ],
};

await writeFile(new URL("../docs/benchmark-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
console.log("Wrote docs/benchmark-results.json — " + passed + "/" + rows.length + " passed");
