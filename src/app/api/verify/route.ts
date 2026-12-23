import { NextRequest, NextResponse } from "next/server";
import { verify } from "@/lib/engine";
import { resolveWorkerContext } from "@/lib/keys";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const input = typeof body?.claim === "string" ? body.claim : typeof body?.input === "string" ? body.input : "";
    if (!input.trim()) {
      return NextResponse.json({ error: "Provide a non-empty 'claim' (or 'input') string." }, { status: 400 });
    }
    if (input.length > 4000) {
      return NextResponse.json({ error: "Claim too long (max 4000 characters)." }, { status: 400 });
    }
    const context = resolveWorkerContext((name) => req.headers.get(name));
    const report = await verify(input, { context });
    return NextResponse.json(report);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Verification failed" }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({
    name: "VeriMesh Verify",
    method: "POST",
    body: { claim: "string" },
    headers: {
      "x-verimesh-chutes-key": "optional per-request key, never stored",
      "x-verimesh-desearch-key": "optional per-request key, never stored",
      "x-verimesh-sybil-key": "optional per-request key, never stored",
      "x-verimesh-kitani-key": "optional per-request key, never stored",
      "x-verimesh-corcel-key": "optional per-request key, never stored",
    },
    description: "Decomposes a claim, fans out across public sources, SN19 chain reads, the Hippius index when a stored model is named, and keyed Bittensor subnet adapters, then returns consensus, citations, and an honest route record.",
  });
}
