import "server-only";

const RPC = process.env.BITTENSOR_RPC_URL || "https://entrypoint-finney.opentensor.ai:443";

async function rpc<T>(method: string, params: unknown[] = []): Promise<T> {
  const res = await fetch(RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`RPC ${method} -> HTTP ${res.status}`);
  const json = (await res.json()) as { result?: T; error?: { message: string } };
  if (json.error) throw new Error(`RPC ${method}: ${json.error.message}`);
  return json.result as T;
}

/** Curated directory of notable Bittensor subnets VeriMesh can route through. */
export interface SubnetInfo {
  netuid: number;
  name: string;
  role: "inference" | "search" | "verification" | "data" | "finance";
  note: string;
  adapter?: "chutes" | "corcel" | "desearch";
}

export const SUBNET_DIRECTORY: SubnetInfo[] = [
  { netuid: 1, name: "Apex (Macrocosmos)", role: "inference", note: "Flagship text inference & reasoning" },
  { netuid: 4, name: "Targon", role: "inference", note: "Deterministic verified inference" },
  { netuid: 18, name: "Cortex.t / Zeus", role: "inference", note: "Synthetic multimodal intelligence", adapter: "corcel" },
  { netuid: 19, name: "Vision (Nineteen)", role: "inference", note: "Fast open-model inference", adapter: "chutes" },
  { netuid: 22, name: "Desearch", role: "search", note: "Decentralized real-time web & X search", adapter: "desearch" },
  { netuid: 44, name: "Score", role: "verification", note: "Scoring & evaluation commodity" },
  { netuid: 64, name: "Chutes", role: "inference", note: "Serverless decentralized compute & LLM inference", adapter: "chutes" },
];

export interface NetworkStatus {
  rpc: string;
  blockNumber: number | null;
  isSyncing: boolean | null;
  peers: number | null;
  latencyMs: number;
  healthy: boolean;
  subnets: SubnetInfo[];
  checkedAt: string;
  error?: string;
}

export async function getNetworkStatus(): Promise<NetworkStatus> {
  const start = Date.now();
  const base = {
    rpc: RPC.replace(/^https?:\/\//, ""),
    subnets: SUBNET_DIRECTORY,
    checkedAt: new Date().toISOString(),
  };
  try {
    const [health, header] = await Promise.all([
      rpc<{ isSyncing: boolean; peers: number }>("system_health"),
      rpc<{ number: string }>("chain_getHeader"),
    ]);
    return {
      ...base,
      blockNumber: parseInt(header.number, 16),
      isSyncing: health.isSyncing,
      peers: health.peers,
      latencyMs: Date.now() - start,
      healthy: true,
    };
  } catch (e) {
    return {
      ...base,
      blockNumber: null, isSyncing: null, peers: null,
      latencyMs: Date.now() - start, healthy: false,
      error: e instanceof Error ? e.message : String(e),
    };
  }
}
