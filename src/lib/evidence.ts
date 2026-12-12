import type { Citation, WorkerEvidence } from "./types";
import { overlapScore, extractNumbers, numericConflict, hasNegation } from "./nlp";

/** Decide stance from lexical overlap + negation parity between claim and evidence. */
export function stanceFromText(claim: string, evidence: string, cites: Citation[]): WorkerEvidence {
  const ov = overlapScore(claim, evidence);
  if (ov < 0.18) {
    return { stance: "neutral", weight: Math.min(0.2, ov), summary: "Low topical overlap with source.", citations: cites };
  }
  const claimNeg = hasNegation(claim);
  const evNeg = hasNegation(evidence);
  const cn = extractNumbers(claim);
  const en = extractNumbers(evidence);
  let numericClash = false;
  if (cn.length && en.length) {
    numericClash = cn.every((c) => en.every((e) => numericConflict(c, e)));
  }
  if (numericClash || claimNeg !== evNeg) {
    return {
      stance: "contradict",
      weight: Math.min(0.9, 0.4 + ov * 0.5),
      summary: "Source text conflicts with the claim (numeric or polarity mismatch).",
      citations: cites,
    };
  }
  return {
    stance: "support",
    weight: Math.min(0.95, 0.35 + ov * 0.6),
    summary: "Source text corroborates the claim's key terms.",
    citations: cites,
  };
}
