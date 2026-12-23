import type { Citation, WorkerEvidence } from "./types";
import { overlapScore, extractNumbers, hasNegation } from "./nlp";
import { isLivePriceClaim } from "./match";

function subnetIds(claim: string): Set<number> {
  const ids = new Set<number>();
  const re = /\b(?:subnet|sn|netuid)\s*#?\s*(\d{1,3})\b/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(claim)) !== null) ids.add(Number(m[1]));
  return ids;
}

function comparable(a: number, b: number): boolean {
  const big = Math.max(Math.abs(a), Math.abs(b));
  const small = Math.min(Math.abs(a), Math.abs(b));
  return small > 0 && big / small <= 20;
}

function sentences(text: string): string[] {
  return text.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);
}

function relevantSentences(claim: string, evidence: string): string[] {
  const scored = sentences(evidence)
    .map((sentence) => ({ sentence, overlap: overlapScore(claim, sentence) }))
    .filter((row) => row.overlap >= 0.15);
  if (!scored.length) return [];
  const best = Math.max(...scored.map((row) => row.overlap));
  const floor = Math.max(0.2, best * 0.8);
  return scored.filter((row) => row.overlap >= floor).map((row) => row.sentence);
}

function sameFigure(a: number, b: number): boolean {
  if (a === b) return true;
  const big = Math.max(Math.abs(a), Math.abs(b));
  return big > 0 && Math.abs(a - b) / big <= 0.02;
}

function numbersMatch(claimNums: number[], evidenceNums: number[]): boolean {
  return claimNums.every((c) => evidenceNums.some((e) => sameFigure(c, e)));
}

function numbersClash(claimNums: number[], evidenceNums: number[]): boolean {
  if (!claimNums.length || !evidenceNums.length) return false;
  if (numbersMatch(claimNums, evidenceNums)) return false;
  return claimNums.some((c) => evidenceNums.some((e) => comparable(c, e) && !sameFigure(c, e)));
}

/** Decide stance from lexical overlap, scoped negation, and comparable numbers. */
export function stanceFromText(claim: string, evidence: string, cites: Citation[]): WorkerEvidence {
  const ov = overlapScore(claim, evidence);
  if (ov < 0.18) {
    return { stance: "neutral", weight: Math.min(0.2, ov), summary: "Low topical overlap with source.", citations: cites };
  }

  const ignored = subnetIds(claim);
  const claimNums = extractNumbers(claim).filter((n) => !ignored.has(n));
  const scoped = relevantSentences(claim, evidence);
  const scopedText = scoped.length ? scoped.join(" ") : evidence;
  const scopedNums = extractNumbers(scopedText);

  if (numbersClash(claimNums, scopedNums.length ? scopedNums : extractNumbers(evidence))) {
    return {
      stance: "contradict",
      weight: Math.min(0.9, 0.4 + ov * 0.5),
      summary: "Source text conflicts with the claim's figures.",
      citations: cites,
    };
  }

  // Long articles contain incidental negation. Only a negated claim is checked
  // against overlapping sentences, so a true fact is not flipped by the word "not".
  if (hasNegation(claim)) {
    const affirmed = scoped.some((s) => !hasNegation(s) && overlapScore(claim.replace(/\b(not|never|no)\b/gi, " "), s) >= 0.25);
    if (affirmed) {
      return {
        stance: "contradict",
        weight: Math.min(0.9, 0.4 + ov * 0.5),
        summary: "Source text conflicts with the claim's polarity.",
        citations: cites,
      };
    }
  }

  return {
    stance: "support",
    weight: Math.min(0.95, 0.35 + ov * 0.6),
    summary: "Source text corroborates the claim's key terms.",
    citations: cites,
  };
}

/**
 * Wikipedia can identify an asset, but it is not a live price feed.
 * A lexical match must not cancel a CoinGecko contradiction on a current price claim.
 */
export function wikiEvidenceForClaim(claim: string, evidence: string, cites: Citation[]): WorkerEvidence {
  const scored = stanceFromText(claim, evidence, cites);
  if (!isLivePriceClaim(claim)) return scored;
  return {
    stance: "neutral",
    weight: cites.length ? 0.15 : 0,
    summary: "Wikipedia matched the asset, but a current price or market cap needs a live market feed.",
    citations: cites,
  };
}

export function citationSnippet(claim: string, extract: string): string {
  const claimNums = extractNumbers(claim);
  const hit = sentences(extract).find((sentence) => {
    if (claimNums.length && claimNums.some((n) => extractNumbers(sentence).some((e) => sameFigure(n, e))) && overlapScore(claim, sentence) >= 0.15) return true;
    if (claimNums.length && claimNums.some((n) => extractNumbers(sentence).some((e) => comparable(n, e) && !sameFigure(n, e))) && overlapScore(claim, sentence) >= 0.15) return true;
    return overlapScore(claim, sentence) >= 0.34;
  });
  return (hit || extract).slice(0, 220);
}
