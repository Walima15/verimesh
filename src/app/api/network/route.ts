import { NextResponse } from "next/server";
import { getNetworkStatus } from "@/lib/bittensor";
import { activeWorkers } from "@/lib/workers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const network = await getNetworkStatus();
  const workers = activeWorkers().map((w) => ({
    id: w.id, label: w.label, routeKind: w.routeKind,
  }));
  return NextResponse.json({ ...network, activeWorkers: workers });
}
