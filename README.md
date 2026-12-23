# VeriMesh

**Decentralized fact-checking and due-diligence copilot** for the [2026 Bittensor Global Hackathon](https://hackquest.io/en/hackathons/2026-Bittensor-Global-Hackathon) — **Track 3: Build with Bittensor Subnets**.

Paste a claim, news headline, research statement, or crypto project pitch. VeriMesh:

1. Decomposes it into atomic sub-claims
2. Reads the **live subnet directory through SN19 blockmachine**, with the Opentensor Finney endpoint only as fallback, and checks free public sources (Wikipedia, Crossref, CoinGecko, with CoinPaprika if CoinGecko does not answer)
3. Uses SN19 Base and Ethereum RPC for on-chain crypto checks, and the public Hippius SN75 index when a claim names a stored model
4. Calls keyed Bittensor subnet adapters only when a key is present for that request: Chutes SN64, Desearch SN22, Sybil on Targon SN4, Kitani SN132
5. Scores a **Consensus Confidence (0–100%)**, verdict, agreement matrix, citations, per-worker latency, and a SHA-256 receipt

> Track 3 focus areas: **multi-subnet orchestration** and **verifiable research and knowledge tools**.

**Pre-existing work.** VeriMesh existed before this draft (GitHub commit `8d29c01`). This draft keeps that product and adds the judging fixes listed below. Judges should treat the SN19 chain path, Hippius model checks, matching fixes, bring-your-own-key subnet path, reliability record, benchmark, and submission story as the work done for this hackathon cycle.

---

## Hackathon submission checklist

| Deliverable | Status |
|---|---|
| Project overview and Track 3 selection | This README and the in-app Rubric tab |
| Setup docs | Below |
| Functional prototype | Local Next.js app |
| Demo video | Not recorded in this draft |
| Pitch and go-to-market | See below |

**Deadline:** 19 Jan 2027, 17:59 CAT (23:59 UTC+8)  
**Prize pool:** $17,000 (Track 3: $3,000)  
**Eligibility:** 1–5 person teams, ages 18+, one project per participant.

This draft is private until Mwila approves publication. It has not been pushed to GitHub or deployed.

---

## What actually runs without keys

Checked on 23 Dec 2026:

| Route | Keyless? | What it is |
|---|---|---|
| SN19 blockmachine `https://rpc.blockmachine.io` | Yes | Keyless Bittensor RPC. Default path for directory and identity reads. Counted as SN19 only when this host answers. |
| SN19 Base `https://rpc-base.blockmachine.io` and Ethereum `https://rpc-eth.blockmachine.io` | Yes | Keyless EVM reads for chain id and contract code. Same subnet as the Bittensor RPC. No public RPC is substituted and labelled SN19. |
| Opentensor Finney `https://entrypoint-finney.opentensor.ai:443` | Yes | Fallback only if SN19 fails. Labelled Finney fallback. **Not counted as a subnet integration.** |
| Hippius SN75 `https://api.hippius.com/api/models/` | Yes | Public model index. Used only when a claim names Hippius or SN75 and a model. A miss returns zero records. |
| Wikipedia, Crossref, CoinGecko, CoinPaprika fallback | Yes | Public sources. Not Bittensor. CoinPaprika is used only when CoinGecko does not answer, and the report names that route. |
| Chutes SN64 chat | No | Catalog `GET /v1/models` is public. Inference needs an account, key, and prepaid credits. The catalog alone is not treated as a verification worker. |
| Desearch SN22 search | No | Search returned 401 without a key. |
| Sybil / Targon SN4 | No | Model list is public. Chat needs a key. Docs say inference is free only until 1 Jan 2027. |
| Kitani SN132 | No | Model list is public. Chat needs a key. Free tier requires signup. |
| Corcel | Unconfirmed | API host did not answer from this environment. The live directory names SN18 as Zeus, so Corcel is not labelled SN18. |
| OpenTau `api.opentau.ai` | No | Returned 404 Application not found on 23 Dec 2026. Not used. |

A judge who opens the app with no keys should see SN19 answer the directory read. SN75 answers only when the claim is about a model stored on Hippius. Keyed inference and search workers appear as **skipped**, with the reason. They do not pretend to have run.

Other keyless endpoints checked on 23 Dec 2026 and left out: Chutes model catalog (not inference), Desearch OpenAPI (not search), Data Universe, Nineteen, Macrocosmos, OpenKaito, Masa, Gradients, and Ridges did not offer a working keyless fact-check commodity. Public Finney proxies such as Metagraphed, OnFinality, and Taostats are not subnet commodities.

Bring-your-own-key: paste a key in the UI or send it as a request header. The key is used for that request only. It is not stored, written to local storage, or logged.

---

## Live subnet directory

The telemetry bar and the SN19 worker decode `subnetInfo_getAllDynamicInfo` from `https://rpc.blockmachine.io`. If that host fails, VeriMesh retries `https://entrypoint-finney.opentensor.ai:443` and labels the fallback. Names come from chain, not a hard-coded list.

On the recorded fixture used by the tests:

| Netuid | Live name | Old hard-coded label |
|---|---|---|
| 4 | Targon | Targon |
| 18 | Zeus | Cortex.t / Zeus, mapped to Corcel |
| 19 | blockmachine | Vision, mapped to Chutes |
| 22 | Desearch | Desearch |
| 34 | Yugos | not listed; BitMind is no longer this netuid |
| 44 | Autonomy | Score |
| 64 | Chutes | Chutes |
| 132 | kitani | not listed |

---

## Track 3 rubric mapping

| Criterion | Weight | Where it shows |
|---|---|---|
| Product relevance and utility | 20% | Verify flow for claims, headlines, and pitches |
| Effective use of Bittensor subnets | 20% | Keyless SN19 RPC for directory and Base/Ethereum reads; SN75 Hippius index for model-storage claims; keyed Chutes, Desearch, Sybil/Targon, and Kitani workers skipped honestly when unkeyed |
| Creativity and innovation | 15% | Multi-worker consensus, disagreement matrix, SN19 identity and EVM checks, Hippius storage checks, recomputable receipt |
| Technical execution and reliability | 15% | Timeouts, retries, CoinGecko fallback, latency, skipped/failed states, labelled benchmark |
| Design and UX | 10% | Existing paper / ink / emerald identity, route labels, key panel |
| Competitive advantage | 10% | Independent sources can disagree; a single closed model cannot show that |
| Growth and commercialization | 10% | Free keyless tier, BYOK subnet tier, open API |
| Multi-subnet bonus | up to +10 | Only if two or more distinct subnets actually answer. SN19 Bittensor RPC and SN19 EVM RPC are one subnet. A Finney fallback does not count. |

---

## Architecture

```
VeriMesh UI (Next.js 16)
  Telemetry · Verify · Benchmark · Rubric · API Playground
           |
           v  POST /api/verify   (optional per-request key headers)
        Engine
  decompose -> fan-out -> score -> receipt
     |            |            |
 SN19 directory     public sources     keyed adapters
 SN19 Base/Eth RPC  Wikipedia          SN64 Chutes
 SN75 Hippius index Crossref           SN22 Desearch
 Finney fallback    CoinGecko          SN4 Sybil / Targon
                                       SN132 Kitani
                    |
         Consensus + Verdict + Matrix + Citations + route record

GET /api/network   -> SN19 health, live directory, and worker availability
GET /api/benchmark -> measured keyless benchmark results
```

---

## One-command local run

```bash
cd verimesh
cp .env.example .env.local   # optional
npm install
npm run dev                  # http://localhost:3100
```

| Command | Purpose |
|---|---|
| `npm run dev` | Local Next.js on port 3100 |
| `npm test` | Vitest unit and engine tests |
| `npm run build` | Production build |
| `npm run benchmark` | Measure the labelled claim set against a running server |

### API

**`POST /api/verify`**

```bash
curl -s -X POST http://localhost:3100/api/verify \
  -H 'content-type: application/json' \
  -d '{"claim":"Bittensor subnet 64 is Chutes."}'
```

Optional headers, used for that request only:

- `x-verimesh-chutes-key`
- `x-verimesh-desearch-key`
- `x-verimesh-sybil-key`
- `x-verimesh-kitani-key`
- `x-verimesh-corcel-key`

**`GET /api/network`** — block, peers, latency, the host that served the read, and the live subnet directory.  
**`GET /api/benchmark`** — measured results from the labelled claim set.

---

## Benchmark

The labelled set lives in `src/lib/benchmark-claims.ts`. Measured keyless results are written to `docs/benchmark-results.json` by `npm run benchmark`. Only those measured numbers are shown in the app.

Measured on 23 Dec 2026 against a local server with no subnet API keys:

| Measure | Result |
|---|---|
| Claims | 22 |
| Verdict-family matches | 22 / 22 |
| Median latency | 324 ms |
| Subnet workers that ran | sn19, sn19-evm, sn75 |
| Distinct subnet netuids that ran | SN19, SN75 |

A match means Verified or Partially Supported for a supported label, Contested for a contradicted label, and Unverified for an unverified label. True subnet-identity claims landed as Partially Supported. SN19 served those directory reads from `rpc.blockmachine.io`. SN19 Base RPC answered the chain-id and USDC checks. The Hippius index answered the model-storage claims. These figures are from that one run. They are not a general accuracy claim.

---

## Visual identity

Editorial forensic-intelligence aesthetic — warm alabaster paper (`#F7F6F2`), ink black (`#111827`), forest emerald (`#065F46`) for verified consensus, terracotta (`#B91C1C`) for contradictions.

---

## Go-to-market

- **Who:** journalists, crypto due-diligence analysts, and agent builders who cannot treat one model as a source of record.
- **Job:** turn a claim into sub-claims, show which sources agree or conflict, and cite the route that answered.
- **Why Bittensor:** SN19 serves keyless chain reads. Hippius SN75 can confirm a stored model. Desearch can return live search citations from SN22. Chutes, Sybil/Targon, and Kitani can add independent model votes. Public sources stay available when a keyed subnet is absent or a route fails.
- **Offer:** free keyless tier for public sources, SN19 reads, and Hippius model checks. Inference and search run when the caller supplies a key. A later hosted tier can bill only for subnet calls that answer. No card is required to try the product.
- **Acquisition:** open `POST /api/verify` for agents, a HackQuest walkthrough, and Bittensor community channels.
- **After the hackathon:** keep the live directory decoder current, add more subnet adapters only when they can be demonstrated, and publish benchmark reruns rather than estimated accuracy.

---

## License

MIT — built by Mwila Alfred Walima for the 2026 Bittensor Global Hackathon.
