# VeriMesh

**Decentralized fact-checking & due-diligence copilot** for the [2026 Bittensor Global Hackathon](https://hackquest.io/en/hackathons/2026-Bittensor-Global-Hackathon) — **Track 3: Build with Bittensor Subnets**.

Paste a claim, news headline, research statement, or crypto project pitch. VeriMesh:

1. Decomposes it into atomic sub-claims
2. Fans out in parallel across independent **Bittensor subnet adapters** (Chutes SN64, Corcel SN18, Desearch SN22) when API keys are present
3. Always falls back to **free public-source verifiers** (Wikipedia, Crossref, CoinGecko) so the product works with **zero paid keys**
4. Scores a **Consensus Confidence (0–100%)**, verdict, agreement/contradiction matrix, clickable citations, and per-worker latency

> Track 3 focus areas hit: **multi-subnet orchestration** + **verifiable research & knowledge tools**.

---

## Hackathon submission checklist

| Deliverable | Status |
|---|---|
| Project overview & Track 3 selection | README (this file) |
| Open-source GitHub repo + setup docs | Ready (pending Mwila approval to push) |
| Functional prototype / PoC | Local Next.js app |
| Demo video / walkthrough | TBD after deploy |
| Short pitch / GTM notes | See Go-to-market below |

**Deadline:** 12 Jan 2027, 17:59 CAT (11:59 PM UTC+8)
**Prize pool:** $17,000 (Track 3: $3,000)
**Eligibility:** 1–5 person teams, ages 18+, one project per participant.

---

## Architecture

```
VeriMesh UI (Next.js 16)
  Telemetry · Verify · API Playground
           |
           v  POST /api/verify
        Engine
  decompose -> fan-out -> score
     |          |          |
 SN64 Chutes  SN18 Corcel  SN22 Desearch   + Wikipedia / Crossref / CoinGecko
 (optional)   (optional)   (optional)        (always on, free, no key)
     \__________|__________/________________/
                    |
         Consensus Confidence + Verdict + Matrix + Citations

GET /api/network -> Live Finney JSON-RPC (system_health, chain_getHeader)
                 + curated subnet directory
```

### Live Bittensor data (no key required)

- **Finney RPC:** `https://entrypoint-finney.opentensor.ai:443`
  Verified live: `system_health` (peers, sync) + `chain_getHeader` (block height).
- **Subnet directory (curated):** SN1 Apex, SN4 Targon, SN18 Cortex/Zeus, SN19 Vision, SN22 Desearch, SN44 Score, SN64 Chutes.

### Plug-and-play subnet keys (optional)

| Env var | Subnet | Role |
|---|---|---|
| `CHUTES_API_KEY` | SN64 Chutes | Decentralized LLM inference |
| `CORCEL_API_KEY` | SN18 Cortex via Corcel | Inference |
| `DESEARCH_API_KEY` | SN22 Desearch | Decentralized web/X search |
| `TAOSTATS_API_KEY` | — | Analytics (reserved) |
| `BITTENSOR_RPC_URL` | — | Override Finney RPC |

Without any keys, VeriMesh still performs **real multi-source verification** via Wikipedia REST, Crossref, and CoinGecko, and every worker result is labeled with the **exact live route used** — no fabricated citations.

---

## One-command local run

```bash
cd verimesh
cp .env.example .env.local   # optional — leave blank for free public sources
npm install
npm run dev                  # http://localhost:3100
```

### Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Local Next.js on port 3100 |
| `npm test` | Vitest unit + engine tests |
| `npm run build` | Production build |

### API

**`POST /api/verify`**

```bash
curl -s -X POST http://localhost:3100/api/verify \
  -H 'content-type: application/json' \
  -d '{"claim":"Bittensor incentivizes digital commodities via TAO."}'
```

**`GET /api/network`** — live Finney block / peers / latency + active workers.

---

## Visual identity

Editorial forensic-intelligence aesthetic — warm alabaster paper (`#F7F6F2`), ink black (`#111827`), forest emerald (`#065F46`) for verified consensus, terracotta (`#B91C1C`) for contradictions. Distinct from OrbitPay (indigo) and PiGigs (violet).

---

## Go-to-market (short pitch)

- **Who:** journalists, crypto due-diligence analysts, research agents, and diligence tools that cannot trust a single LLM.
- **Why Bittensor:** single-model APIs hallucinate with no accountability. VeriMesh orchestrates *independent* subnet workers and public sources, surfaces agreement vs contradiction, and cites exact routes.
- **Monetization:** free public tier (public sources + Finney telemetry) → paid tier that routes through Chutes / Desearch / Corcel with higher latency SLAs and private report history.
- **Acquisition:** open `POST /api/verify` for agents, HackQuest demo, X walkthrough, and Bittensor Discord.

---

## License

MIT — built by Mwila Alfred Walima for the 2026 Bittensor Global Hackathon.
