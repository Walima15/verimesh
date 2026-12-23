/** Parse a claim that asks whether a model is stored on Hippius SN75. */

export interface HippiusQuery {
  model: string;
  parameterCount?: number;
  license?: string;
}

export function hippiusQueryFor(claim: string): HippiusQuery | null {
  if (!/\b(hippius|subnet\s*75|sn\s*75)\b/i.test(claim)) return null;
  const qualified = claim.match(/\b([A-Za-z0-9._-]+\/[A-Za-z0-9._-]+)\b/);
  const named = claim.match(/\b(?:model|repo)\s+([A-Za-z0-9._-]{2,80})/i);
  const stored = claim.match(/\b(?:stores|hosts|indexes|contains)\s+(?:the\s+)?(?:model\s+)?([A-Za-z0-9._\/-]{2,80})/i);
  const model = (qualified?.[1] || named?.[1] || stored?.[1] || "").replace(/[.,;:]+$/, "");
  if (!model) return null;
  const params = claim.match(/\b([0-9][0-9,]*)\s+parameters\b/i);
  const license = claim.match(/\b(apache-2\.0|mit|gpl-3\.0|bsd-3-clause)\b/i);
  return {
    model,
    parameterCount: params ? Number(params[1].replace(/,/g, "")) : undefined,
    license: license?.[1]?.toLowerCase(),
  };
}

export function modelMatches(query: string, project: string, repo: string): boolean {
  const want = query.toLowerCase();
  const full = (project + "/" + repo).toLowerCase();
  return full === want || repo.toLowerCase() === want;
}
