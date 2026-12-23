import type { Citation, WorkerEvidence } from "./types";
import { extractNetuids } from "./match";

export interface IdentitySubnet {
  netuid: number;
  name: string;
  note: string;
}

function neutral(summary: string): WorkerEvidence {
  return { stance: "neutral", weight: 0, summary, citations: [] };
}

function namesAlign(claimed: string, actual: string): boolean {
  const a = claimed.toLowerCase().replace(/[^a-z0-9]+/g, "");
  const b = actual.toLowerCase().replace(/[^a-z0-9]+/g, "");
  return !!a && !!b && (a === b || a.includes(b) || b.includes(a));
}

/** Keep the clause that names one netuid so a later subnet cannot leak into it. */
export function clauseForNetuid(claim: string, netuid: number): string {
  const re = new RegExp("(?:subnet|sn|netuid)\\s*#?\\s*" + netuid + "\\b", "i");
  const start = claim.search(re);
  if (start < 0) return claim;
  const rest = claim.slice(start);
  const next = rest.slice(1).search(/\b(?:subnet|sn|netuid)\s*#?\s*\d{1,3}\b/i);
  return next >= 0 ? rest.slice(0, next + 1) : rest;
}

export function chainEvidence(claim: string, subnets: IdentitySubnet[], block: number | null, servedBy = "chain directory"): WorkerEvidence {
  const netuids = extractNetuids(claim);
  const citeBase = "https://taostats.io/subnets/";
  if (!netuids.length) {
    const named = subnets.find((s) => s.netuid !== 0 && s.name.length > 2 && new RegExp("\\b" + s.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "i").test(claim));
    if (!named) return neutral("No subnet identity claim to check against the live directory.");
    return {
      stance: "support",
      weight: 0.35,
      summary: named.name + " is present on chain as SN" + named.netuid + ". The directory read was served by " + servedBy + ".",
      citations: [{ title: "SN" + named.netuid + " " + named.name, url: citeBase + named.netuid, snippet: named.note }],
    };
  }

  const cites: Citation[] = [];
  let contradicted = false;
  let supported = false;
  const notes: string[] = [];
  for (const netuid of netuids) {
    const live = subnets.find((s) => s.netuid === netuid);
    if (!live) {
      notes.push("SN" + netuid + " is not in the live directory served by " + servedBy + ".");
      contradicted = true;
      continue;
    }
    cites.push({
      title: "SN" + netuid + " " + live.name + " — " + servedBy,
      url: citeBase + netuid,
      snippet: (live.note || live.name) + (block ? " · block " + block : ""),
    });
    const window = clauseForNetuid(claim, netuid);
    const mentioned = subnets
      .filter((s) => s.netuid !== 0 && s.name.length > 2)
      .find((s) => new RegExp("\\b" + s.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "i").test(window));
    const claimedName = window.match(/\b(?:is|=|:)\s*([A-Za-z][A-Za-z0-9._-]{1,40})/i);
    if (mentioned && mentioned.netuid !== netuid) {
      contradicted = true;
      notes.push("Claim links SN" + netuid + " with " + mentioned.name + ", but the directory names SN" + netuid + " as " + live.name + ".");
    } else if (claimedName && !namesAlign(claimedName[1], live.name) && !/^(a|an|the|live|active)$/i.test(claimedName[1])) {
      contradicted = true;
      notes.push("The directory names SN" + netuid + " as " + live.name + ", not " + claimedName[1] + ".");
    } else if (mentioned && mentioned.netuid === netuid) {
      supported = true;
      notes.push("The directory confirms SN" + netuid + " is " + live.name + ".");
    } else {
      supported = true;
      notes.push("SN" + netuid + " is live as " + live.name + ".");
    }
  }
  const served = " Directory read served by " + servedBy + ".";
  if (contradicted) {
    return { stance: "contradict", weight: 0.85, summary: notes.join(" ") + served, citations: cites };
  }
  if (supported) {
    return { stance: "support", weight: 0.8, summary: notes.join(" ") + served, citations: cites };
  }
  return neutral(notes.join(" ") || "The directory returned no decisive identity match.");
}
