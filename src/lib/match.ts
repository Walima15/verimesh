import { foldText, overlapScore, tokens } from "./nlp";

export interface WikiCandidate {
  key: string;
  title: string;
  description?: string;
  excerpt?: string;
}

const WEAK_TITLES = /disambiguation|topics referred to by the same term/i;

/** Score a Wikipedia hit against the claim. Wrong-entity pages should score near zero. */
export function scoreWikiCandidate(claim: string, query: string, page: WikiCandidate): number {
  const title = foldText(page.title || "");
  const blob = foldText([page.title, page.description, page.excerpt].filter(Boolean).join(" "));
  const claimFold = foldText(claim);
  const queryTokens = tokens(foldText(query)).filter((t) => t.length > 2);
  if (!queryTokens.length) return 0;
  if (WEAK_TITLES.test(page.description || "") || WEAK_TITLES.test(page.title || "")) return 0;

  const titleHits = queryTokens.filter((t) => title.includes(t)).length;
  const desc = foldText(page.description || "");
  const descHits = queryTokens.filter((t) => desc.includes(t)).length;
  const claimOverlap = overlapScore(claimFold, blob);
  const titleFold = title.trim();
  const queryFold = foldText(query).trim();

  // Require the page title or short description to name the query. Excerpt-only overlap
  // is how "Bittensor" previously landed on an unrelated author page.
  if (titleHits === 0 && descHits === 0) return 0;

  // Token tickers must not latch onto unrelated philosophy or biography pages.
  if (/\b(tao|bittensor|subnet|finney)\b/i.test(claim) && !/bittensor|tao|subnet|finney|crypto|token|blockchain/.test(blob)) {
    return 0;
  }
  if (/\btao\b/i.test(claim) && /^tao\b/.test(title) && !/bittensor|token|crypto/.test(blob)) return 0;

  // "Water" must beat "Water polo", and "Einstein" must beat "Einstein family".
  const exact = titleFold === queryFold ? 1 : 0;
  const extraTitleTokens = tokens(titleFold).filter((t) => !queryTokens.includes(t) && !claimFold.includes(t)).length;
  return exact * 1.2 + titleHits * 0.35 + descHits * 0.05 + claimOverlap - extraTitleTokens * 0.25;
}

export function pickWikiCandidate(claim: string, query: string, pages: WikiCandidate[]): WikiCandidate | null {
  let best: WikiCandidate | null = null;
  let bestScore = 0.34;
  for (const page of pages) {
    const score = scoreWikiCandidate(claim, query, page);
    if (score > bestScore) {
      best = page;
      bestScore = score;
    }
  }
  return best;
}

export function wikiQueryFor(claim: string, entities: string[]): string {
  const ents = entities.filter((e) => !/^(The|A|An|Subnet|SN)$/i.test(e));
  if (/\b(bittensor|tao|finney|subnet\s*\d+)\b/i.test(claim)) {
    const focus = ents.find((e) => /bittensor|chutes|desearch|targon|zeus|finney/i.test(e)) || "Bittensor";
    return focus === "TAO" || /^tao$/i.test(focus) ? "Bittensor" : focus;
  }
  return ents[0] || claim.split(/\s+/).slice(0, 5).join(" ");
}

const TOKEN_ALIASES: Record<string, string> = {
  tao: "bittensor",
  bittensor: "bittensor",
  bitcoin: "bitcoin",
  btc: "bitcoin",
  ethereum: "ethereum",
  eth: "ethereum",
  solana: "solana",
  sol: "solana",
};

export interface ResolvedToken {
  id: string;
  name: string;
  symbol: string;
}

/** Identify a traded token without treating bare numbers such as "1 trillion" as tickers. */
export function mentionedTokenId(claim: string): string | null {
  const low = claim.toLowerCase();
  const marketish = /\b(market cap|mcap|price|token|coin|trades|trading|usd|supply)\b/.test(low) || /\$/.test(claim);
  if (!marketish) return null;
  for (const [alias, id] of Object.entries(TOKEN_ALIASES)) {
    const re = new RegExp("\\b" + alias + "\\b", "i");
    if (re.test(claim)) return id;
  }
  return null;
}

export function pickSearchCoin(
  claim: string,
  coins: { id: string; name: string; symbol: string; market_cap_rank?: number | null }[]
): ResolvedToken | null {
  const low = " " + claim.toLowerCase() + " ";
  const ranked = coins
    .filter((c) => c && c.id && c.symbol && c.symbol.length >= 2 && !/^\d+$/.test(c.name) && !/^\d+$/.test(c.symbol))
    .filter((c) => {
      const name = c.name.toLowerCase();
      const symbol = c.symbol.toLowerCase();
      return low.includes(" " + name + " ") || new RegExp("\\b" + symbol.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b").test(claim);
    })
    .sort((a, b) => (a.market_cap_rank ?? 99999) - (b.market_cap_rank ?? 99999));
  const top = ranked[0];
  return top ? { id: top.id, name: top.name, symbol: top.symbol } : null;
}

/** Live price or market-cap claims need a market feed. A encyclopedia page is not that feed. */
export function isLivePriceClaim(claim: string): boolean {
  return /\b(market cap|mcap|price|trades|trading)\b/i.test(claim) || /\$\s?\d/.test(claim);
}

const GENERIC_ANCHORS = new Set(["usd", "us", "usa", "uk", "eu", "the", "and", "for"]);

/** Drop currency codes and unit words so Crossref cannot match on "USD" or "Celsius" alone. */
export function scholarlyAnchors(entities: string[], claim: string): string[] {
  const extra: string[] = [];
  if (/\btao\b/i.test(claim)) extra.push("Bittensor");
  const cleaned = [...entities, ...extra].filter((name) => name && name.length > 2 && !GENERIC_ANCHORS.has(name.toLowerCase()) && !/^(celsius|fahrenheit|kelvin)$/i.test(name));
  if (!cleaned.length) return extra;
  // The first named entity is the subject. Later capitalized words are often units or places.
  return [...new Set([cleaned[0], ...extra])];
}

export function extractNetuids(claim: string): number[] {
  const out = new Set<number>();
  const re = /\b(?:subnet|sn|netuid)\s*#?\s*(\d{1,3})\b/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(claim)) !== null) out.add(Number(m[1]));
  return [...out];
}
