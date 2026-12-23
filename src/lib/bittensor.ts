import "server-only";
import { decodeAllDynamicInfo, displayName, type ChainSubnet } from "./scale";

const SN19_RPC = process.env.BITTENSOR_SN19_RPC_URL || "https://rpc.blockmachine.io";
const FINNEY_FALLBACK_RPC = process.env.BITTENSOR_RPC_URL || "https://entrypoint-finney.opentensor.ai:443";
const DIRECTORY_TTL_MS = 60_000;

export interface RpcServe {
  /** Host that actually answered. */
  host: string;
  endpoint: string;
  /** 19 only when SN19 blockmachine served the call. */
  netuid: 19 | null;
  fallback: boolean;
}

async function rpcOn<T>(endpoint: string, method: string, params: unknown[] = [], timeout = 8000): Promise<T> {
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(timeout),
  });
  if (!res.ok) throw new Error(`RPC ${method} -> HTTP ${res.status}`);
  const json = (await res.json()) as { result?: T; error?: { message: string } };
  if (json.error) throw new Error(`RPC ${method}: ${json.error.message}`);
  return json.result as T;
}

function hostOf(endpoint: string): string {
  return endpoint.replace(/^https?:\/\//, "").replace(/\/$/, "");
}

/** Prefer SN19 blockmachine. Use the Opentensor Finney entrypoint only if SN19 fails. */
export async function rpcPreferSn19<T>(method: string, params: unknown[] = [], timeout = 8000): Promise<{ result: T; serve: RpcServe }> {
  try {
    const result = await rpcOn<T>(SN19_RPC, method, params, timeout);
    return { result, serve: { host: hostOf(SN19_RPC), endpoint: SN19_RPC, netuid: 19, fallback: false } };
  } catch (primary) {
    try {
      const result = await rpcOn<T>(FINNEY_FALLBACK_RPC, method, params, timeout);
      return { result, serve: { host: hostOf(FINNEY_FALLBACK_RPC), endpoint: FINNEY_FALLBACK_RPC, netuid: null, fallback: true } };
    } catch {
      throw primary instanceof Error ? primary : new Error(String(primary));
    }
  }
}

export async function evmRpc(chain: "base" | "ethereum", method: string, params: unknown[] = [], timeout = 8000): Promise<{ result: unknown; serve: RpcServe }> {
  const endpoint = chain === "base"
    ? (process.env.BITTENSOR_SN19_BASE_RPC_URL || "https://rpc-base.blockmachine.io")
    : (process.env.BITTENSOR_SN19_ETH_RPC_URL || "https://rpc-eth.blockmachine.io");
  const result = await rpcOn<unknown>(endpoint, method, params, timeout);
  return { result, serve: { host: hostOf(endpoint), endpoint, netuid: 19, fallback: false } };
}

export interface SubnetInfo {
  netuid: number;
  name: string;
  role: "inference" | "search" | "verification" | "data" | "finance" | "chain" | "other";
  note: string;
  url?: string;
  tokenSymbol?: string;
  adapter?: "chutes" | "desearch" | "sybil" | "kitani";
  source: "sn19" | "finney-fallback";
}

/** Adapters VeriMesh can call. Netuids are confirmed against the live directory at runtime. */
export const ADAPTER_HINTS: Record<number, SubnetInfo["adapter"]> = {
  4: "sybil",
  22: "desearch",
  64: "chutes",
  132: "kitani",
};

function roleFor(netuid: number, name: string, description: string): SubnetInfo["role"] {
  const text = (name + " " + description).toLowerCase();
  if (ADAPTER_HINTS[netuid] === "desearch" || /search/.test(text)) return "search";
  if (ADAPTER_HINTS[netuid] || /inferen|compute|llm|model/.test(text)) return "inference";
  if (/storage|data|scrap/.test(text)) return "data";
  if (netuid === 0) return "chain";
  return "other";
}

export function toSubnetInfo(subnet: ChainSubnet, source: SubnetInfo["source"]): SubnetInfo {
  const name = displayName(subnet);
  const description = subnet.identity?.description || "";
  return {
    netuid: subnet.netuid,
    name,
    role: roleFor(subnet.netuid, name, description),
    note: description || ("On-chain subnet name " + name),
    url: subnet.identity?.url || undefined,
    tokenSymbol: subnet.tokenSymbol || undefined,
    adapter: ADAPTER_HINTS[subnet.netuid],
    source,
  };
}

let directoryCache: { at: number; block: number | null; subnets: SubnetInfo[]; serve: RpcServe } | null = null;

export async function getLiveSubnetDirectory(): Promise<{ subnets: SubnetInfo[]; block: number | null; serve: RpcServe; cached: boolean }> {
  if (directoryCache && Date.now() - directoryCache.at < DIRECTORY_TTL_MS) {
    return { subnets: directoryCache.subnets, block: directoryCache.block, serve: directoryCache.serve, cached: true };
  }

  const read = async (endpoint: string, serve: RpcServe) => {
    const [raw, header] = await Promise.all([
      rpcOn<number[]>(endpoint, "subnetInfo_getAllDynamicInfo", [], 12000),
      rpcOn<{ number: string }>(endpoint, "chain_getHeader").catch(() => null),
    ]);
    const source: SubnetInfo["source"] = serve.netuid === 19 ? "sn19" : "finney-fallback";
    const decoded = decodeAllDynamicInfo(raw);
    const subnets = decoded.map((subnet) => toSubnetInfo(subnet, source)).sort((a, b) => a.netuid - b.netuid);
    const block = header?.number ? parseInt(header.number, 16) : null;
    return { subnets, block, serve };
  };

  let loaded: { subnets: SubnetInfo[]; block: number | null; serve: RpcServe };
  try {
    loaded = await read(SN19_RPC, { host: hostOf(SN19_RPC), endpoint: SN19_RPC, netuid: 19, fallback: false });
  } catch {
    loaded = await read(FINNEY_FALLBACK_RPC, { host: hostOf(FINNEY_FALLBACK_RPC), endpoint: FINNEY_FALLBACK_RPC, netuid: null, fallback: true });
  }
  directoryCache = { at: Date.now(), ...loaded };
  return { ...loaded, cached: false };
}

export function findSubnet(subnets: SubnetInfo[], netuid: number): SubnetInfo | undefined {
  return subnets.find((s) => s.netuid === netuid);
}

export interface NetworkStatus {
  rpc: string;
  rpcServedBy: "sn19" | "finney-fallback" | "unavailable";
  blockNumber: number | null;
  isSyncing: boolean | null;
  peers: number | null;
  latencyMs: number;
  healthy: boolean;
  subnets: SubnetInfo[];
  directorySource: "sn19" | "finney-fallback" | "unavailable";
  directoryCount: number;
  checkedAt: string;
  error?: string;
}

export async function getNetworkStatus(): Promise<NetworkStatus> {
  const start = Date.now();
  const base = { checkedAt: new Date().toISOString() };
  try {
    const health = await rpcPreferSn19<{ isSyncing: boolean; peers: number }>("system_health");
    const header = await rpcOn<{ number: string }>(health.serve.endpoint, "chain_getHeader");
    const directory = await getLiveSubnetDirectory().catch(() => null);
    const served = health.serve.netuid === 19 ? "sn19" : "finney-fallback";
    return {
      ...base,
      rpc: health.serve.host,
      rpcServedBy: served,
      blockNumber: parseInt(header.number, 16),
      isSyncing: health.result.isSyncing,
      peers: health.result.peers,
      latencyMs: Date.now() - start,
      healthy: true,
      subnets: directory?.subnets ?? [],
      directorySource: directory ? (directory.serve.netuid === 19 ? "sn19" : "finney-fallback") : "unavailable",
      directoryCount: directory?.subnets.length ?? 0,
    };
  } catch (e) {
    return {
      ...base,
      rpc: directoryCache?.serve.host ?? hostOf(SN19_RPC),
      rpcServedBy: "unavailable",
      blockNumber: null, isSyncing: null, peers: null,
      latencyMs: Date.now() - start, healthy: false,
      subnets: directoryCache?.subnets ?? [],
      directorySource: directoryCache ? (directoryCache.serve.netuid === 19 ? "sn19" : "finney-fallback") : "unavailable",
      directoryCount: directoryCache?.subnets.length ?? 0,
      error: e instanceof Error ? e.message : String(e),
    };
  }
}
