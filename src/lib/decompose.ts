import type { SubClaim } from "./types";

const CRYPTO_HINTS = [
  "token","coin","crypto","blockchain","usdc","usdt","defi","bitcoin","ethereum","solana",
  "stellar","tao","bittensor","market cap","mcap","price","airdrop","on-chain","onchain","stablecoin","wallet"
];

/** Rough stopword set for naive capitalized-entity extraction. */
const STOP = new Set([
  "The","A","An","This","That","These","Those","It","They","We","I","In","On","At","Of","For","And","But","Or",
  "According","Recently","Today","Yesterday","However","Also","Is","Are","Was","Were","Has","Have","Had"
]);

export function extractEntities(text: string): string[] {
  const out = new Set<string>();
  // Multi-word Capitalized sequences
  const re = /([A-Z][a-zA-Z0-9.+-]*(?:\s+[A-Z][a-zA-Z0-9.+-]*)*)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const phrase = m[1].trim();
    const firstWord = phrase.split(/\s+/)[0];
    if (STOP.has(firstWord) && !phrase.includes(" ")) continue;
    if (phrase.length < 2) continue;
    out.add(phrase);
  }
  // Ticker-like all caps tokens
  const tick = text.match(/\b[A-Z]{2,6}\b/g) || [];
  for (const t of tick) if (!STOP.has(t)) out.add(t);
  return [...out].slice(0, 8);
}

export function detectKind(text: string): SubClaim["kind"] {
  const low = text.toLowerCase();
  if (CRYPTO_HINTS.some((h) => low.includes(h))) return "crypto";
  if (/[A-Z][a-z]+/.test(text)) return "entity";
  return "general";
}

/**
 * Break a block of input into atomic sub-claims.
 * Splits on sentence boundaries plus strong conjunctions, trims noise,
 * and caps the fan-out so verification stays bounded.
 */
export function decompose(input: string, max = 6): SubClaim[] {
  const cleaned = input.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];
  const rough = cleaned
    .split(/(?<=[.!?])\s+|\s+(?:;|—|\band\b(?=\s+[A-Z]))\s+/g)
    .map((s) => s.trim())
    .filter((s) => s.length >= 8);
  const sentences = rough.length ? rough : [cleaned];
  const seen = new Set<string>();
  const subs: SubClaim[] = [];
  for (const s of sentences) {
    const key = s.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    subs.push({
      index: subs.length,
      text: s,
      kind: detectKind(s),
      entities: extractEntities(s),
    });
    if (subs.length >= max) break;
  }
  return subs;
}
