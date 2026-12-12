import { NextRequest, NextResponse } from "next/server";
import { verify } from "@/lib/engine";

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
    const report = await verify(input);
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
    description: "Decomposes a claim into atomic sub-claims, fans out across Bittensor subnet adapters (when keyed) and free public-source verifiers, and returns a Consensus Confidence Score with citations.",
  });
}
