// Lightweight lexical entailment helpers used by public-source workers to
// derive an honest support / contradict / neutral stance from retrieved text.
const STOP = new Set([
  "the","a","an","of","to","in","on","at","is","are","was","were","be","been","being","and","or","but","for",
  "with","as","by","that","this","these","those","it","its","from","has","have","had","will","would","can","could",
  "their","they","we","you","he","she","his","her","which","who","whom","what","when","where","there","than","then",
  "about","into","over","after","before","also","more","most","such","per","via","using","use","used",
]);

export function tokens(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9.$%]+/g) || []).filter((t) => t.length > 2 && !STOP.has(t));
}

export function significant(text: string): Set<string> {
  return new Set(tokens(text));
}

/** Jaccard-ish overlap: share of claim tokens present in the evidence text. */
export function overlapScore(claim: string, evidence: string): number {
  const c = significant(claim);
  if (c.size === 0) return 0;
  const e = significant(evidence);
  let hit = 0;
  for (const t of c) if (e.has(t)) hit++;
  return hit / c.size;
}

export function extractNumbers(text: string): number[] {
  const out: number[] = [];
  const re = /\$?\s?([0-9][0-9,]*(?:\.[0-9]+)?)\s?(k|m|b|bn|t|tn|billion|million|thousand|trillion|%)?/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    let n = parseFloat(m[1].replace(/,/g, ""));
    const u = (m[2] || "").toLowerCase();
    if (u === "k" || u === "thousand") n *= 1e3;
    else if (u === "m" || u === "million") n *= 1e6;
    else if (u === "b" || u === "bn" || u === "billion") n *= 1e9;
    else if (u === "t" || u === "tn" || u === "trillion") n *= 1e12;
    out.push(n);
  }
  return out;
}

export function hasNegation(text: string): boolean {
  return /\b(not|never|no|false|fake|hoax|scam|debunk|myth|incorrect|untrue)\b/i.test(text);
}

/** Compare two numeric magnitudes; true if they disagree by more than tolerance. */
export function numericConflict(a: number, b: number, tolerance = 0.25): boolean {
  if (a === 0 && b === 0) return false;
  const big = Math.max(Math.abs(a), Math.abs(b));
  if (big === 0) return false;
  return Math.abs(a - b) / big > tolerance;
}

export function foldText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/décentralisé|decentralise/g, "decentralized")
    .replace(/reseau/g, "network")
    .replace(/protocole/g, "protocol")
    .replace(/apprentissage automatique/g, "machine learning")
    .replace(/intelligence artificielle/g, "artificial intelligence");
}
