import { NextRequest, NextResponse } from "next/server";
import { getNetworkStatus } from "@/lib/bittensor";
import { resolveWorkerContext } from "@/lib/keys";
import { workerCatalog } from "@/lib/workers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const network = await getNetworkStatus();
  const context = resolveWorkerContext((name) => req.headers.get(name));
  const workers = workerCatalog(context);
  return NextResponse.json({
    ...network,
    activeWorkers: workers.filter((w) => w.available),
    workers,
    subnetIntegrationsNote: "SN19 is counted only when rpc.blockmachine.io or an SN19 EVM host answered. A Finney fallback is chain provenance. SN75 is counted only when the Hippius model index answered a model-storage claim.",
  });
}
