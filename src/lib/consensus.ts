import type {
  SubClaim, SubClaimConsensus, WorkerResult, Verdict, MatrixCell, Stance, Citation,
} from "./types";

/**
 * Aggregate per-worker evidence into a consensus score for one sub-claim.
 * Support and contradiction are weighted sums of each worker's signed evidence
 * weight; neutral evidence counts toward coverage but not toward a stance.
 */
export function scoreSubClaim(sub: SubClaim, workers: WorkerResult[]): SubClaimConsensus {
  let support = 0, contradict = 0, neutral = 0;
  for (const w of workers) {
    if (!w.ok) continue;
    const ev = w.evidence[sub.index];
    if (!ev) continue;
    if (ev.stance === "support") support += ev.weight;
    else if (ev.stance === "contradict") contradict += ev.weight;
    else neutral += ev.weight;
  }
  const decisive = support + contradict;
  let stance: Stance = "neutral";
  if (decisive > 0) stance = support >= contradict ? "support" : "contradict";
  // Confidence: dominant side share of decisive signal, damped by total coverage.
  const coverage = Math.min(1, (support + contradict + neutral) / 1.5);
  const dominance = decisive > 0 ? Math.abs(support - contradict) / decisive : 0;
  const confidence = Math.round(dominance * coverage * 100);
  return { subClaim: sub, support, contradict, neutral, stance, confidence };
}

export function buildMatrix(subs: SubClaim[], workers: WorkerResult[]): MatrixCell[][] {
  return subs.map((sub) =>
    workers.map((w) => {
      const ev = w.ok ? w.evidence[sub.index] : undefined;
      return ev
        ? { stance: ev.stance, weight: ev.weight }
        : { stance: "neutral" as Stance, weight: 0 };
    })
  );
}

/** Roll per-sub-claim consensus up into an overall verdict + confidence. */
export function aggregate(subs: SubClaimConsensus[]): { verdict: Verdict; confidence: number } {
  if (!subs.length) return { verdict: "Unverified", confidence: 0 };
  const supported = subs.filter((s) => s.stance === "support");
  const contradicted = subs.filter((s) => s.stance === "contradict");
  const avgConf = Math.round(subs.reduce((a, s) => a + s.confidence, 0) / subs.length);

  // Any decisive contradiction with real confidence => Contested.
  if (contradicted.some((s) => s.confidence >= 40)) {
    return { verdict: "Contested", confidence: avgConf };
  }
  const supportShare = supported.length / subs.length;
  const covered = subs.filter((s) => s.confidence > 0).length / subs.length;
  if (covered < 0.34 || avgConf < 20) return { verdict: "Unverified", confidence: avgConf };
  if (supportShare >= 0.8 && avgConf >= 60) return { verdict: "Verified", confidence: avgConf };
  return { verdict: "Partially Supported", confidence: avgConf };
}

export function collectCitations(workers: WorkerResult[]): Citation[] {
  const seen = new Set<string>();
  const out: Citation[] = [];
  for (const w of workers) {
    if (!w.ok) continue;
    for (const ev of w.evidence) {
      for (const c of ev?.citations ?? []) {
        if (!c.url || seen.has(c.url)) continue;
        seen.add(c.url);
        out.push(c);
      }
    }
  }
  return out;
}
