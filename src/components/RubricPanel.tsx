export function RubricPanel() {
  const rows = [
    ["Product relevance 20%", "Claim checking for journalists, crypto diligence analysts, and agents that cannot trust one model."],
    ["Effective subnet use 20%", "SN19 blockmachine serves keyless chain reads. SN75 Hippius checks model-storage claims. Chutes, Desearch, Sybil/Targon, and Kitani run only when a key is supplied. Each report names the route that answered."],
    ["Creativity 15%", "Independent workers, an agreement matrix, chain-backed subnet identity, and a SHA-256 receipt a reader can recompute."],
    ["Execution and reliability 15%", "Timeouts, retries, a CoinPaprika fallback when CoinGecko does not answer, per-worker latency, skipped/failed states, and a labelled benchmark with measured results."],
    ["Design and UX 10%", "The existing paper, ink, and emerald identity, with clearer route labels and a key panel that never stores secrets."],
    ["Competitive advantage 10%", "A single closed model cannot show disagreement across independent sources. Subnet search and inference add that when keyed."],
    ["Growth 10%", "Free keyless tier for public and chain checks; BYOK subnet tier; open POST /api/verify for agents."],
    ["Bonus up to +10", "Bonus requires two or more distinct subnets that actually answer. SN19 Base and Bittensor RPC are one subnet. A Finney fallback does not count."],
  ];

  return (
    <section className="panel rounded-2xl p-5 space-y-5">
      <div>
        <h2 className="font-serif text-2xl font-semibold tracking-tight">Track 3 rubric and go-to-market</h2>
        <p className="mt-1 text-sm text-[var(--color-ink-soft)]">
          Submission deadline: 19 January 2027, 17:59 CAT (23:59 UTC+8). Pre-existing VeriMesh code from before this draft is disclosed in the README; this draft adds the judging fixes.
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-[var(--color-line)] text-[var(--color-muted)]">
              <th className="py-2 pr-3 font-medium">Criterion</th>
              <th className="py-2 font-medium">Where VeriMesh shows it</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([k, v]) => (
              <tr key={k} className="border-b border-[var(--color-line)]/70 align-top">
                <td className="py-2 pr-3 font-medium whitespace-nowrap">{k}</td>
                <td className="py-2 text-[var(--color-ink-soft)]">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <Card title="Who pays" body="Newsrooms, crypto research desks, and agent builders who need cited agreement rather than one model's answer." />
        <Card title="Why subnets" body="SN19 returns live chain and EVM reads. Hippius confirms whether a named model is stored. Desearch, Chutes, Sybil, and Kitani add search or model votes when keyed." />
        <Card title="Path after the hackathon" body="Keep the free keyless tier. Offer a hosted subnet tier later, billed only for routes that answer. Do not require a card to try the product." />
      </div>
    </section>
  );
}

function Card({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-xl border border-[var(--color-line)] bg-[var(--color-paper)] p-4">
      <h3 className="font-serif text-lg font-semibold">{title}</h3>
      <p className="mt-1 text-sm leading-relaxed text-[var(--color-ink-soft)]">{body}</p>
    </div>
  );
}
