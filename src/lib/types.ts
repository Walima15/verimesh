// Core shared types for VeriMesh verification engine.
export type Verdict = "Verified" | "Partially Supported" | "Contested" | "Unverified";
export type Stance = "support" | "contradict" | "neutral";
export type RouteKind = "bittensor-subnet" | "bittensor-chain" | "public-source" | "unconfirmed-gateway";
export type WorkerStatus = "ok" | "failed" | "skipped" | "timeout";
export type AuthMode = "none" | "env" | "request";

export interface Citation {
  title: string;
  url: string;
  snippet?: string;
}

export interface WorkerEvidence {
  stance: Stance;
  /** 0..1 how strongly this evidence bears on the sub-claim */
  weight: number;
  summary: string;
  citations: Citation[];
}

export interface WorkerResult {
  /** stable id, e.g. "wikipedia" or "chutes" */
  id: string;
  /** human label, e.g. "Wikipedia Knowledge Graph" */
  label: string;
  routeKind: RouteKind;
  /** exact live route string actually used, e.g. "Bittensor SN64 Chutes" or "en.wikipedia.org REST" */
  route: string;
  ok: boolean;
  latencyMs: number;
  /** evidence keyed by sub-claim index */
  evidence: WorkerEvidence[];
  error?: string;
  status?: WorkerStatus;
  /** How this worker was authorized for the run. Keys themselves are never recorded. */
  auth?: AuthMode;
  attempts?: number;
  /** Present when a primary route failed and a documented fallback answered, or when the worker was skipped. */
  note?: string;
  netuid?: number;
}

export interface SubClaim {
  index: number;
  text: string;
  /** detected kind to steer which workers matter */
  kind: "crypto" | "entity" | "general";
  entities: string[];
}

export interface SubClaimConsensus {
  subClaim: SubClaim;
  support: number;
  contradict: number;
  neutral: number;
  stance: Stance;
  confidence: number;
}

export interface VerificationReport {
  id: string;
  input: string;
  createdAt: string;
  verdict: Verdict;
  confidence: number;
  subClaims: SubClaimConsensus[];
  workers: WorkerResult[];
  matrix: MatrixCell[][];
  citations: Citation[];
  routesUsed: string[];
  elapsedMs: number;
  /** SHA-256 over the claim, verdict, citations, and worker routes. Not a chain anchor. */
  receipt?: string;
  subnetWorkersRan?: string[];
  /** Distinct subnet netuids that answered. Two SN19 routes still count as one subnet. */
  subnetNetuidsRan?: number[];
  chainBlock?: number | null;
}

export interface MatrixCell {
  stance: Stance;
  weight: number;
}

export interface SubnetKeys {
  chutes?: string;
  desearch?: string;
  corcel?: string;
  sybil?: string;
  kitani?: string;
}

export interface WorkerContext {
  keys: SubnetKeys;
  auth: Partial<Record<keyof SubnetKeys, AuthMode>>;
}

export interface Worker {
  id: string;
  label: string;
  routeKind: RouteKind;
  netuid?: number;
  available(ctx?: WorkerContext): boolean;
  run(subClaims: SubClaim[], ctx?: WorkerContext): Promise<WorkerResult>;
}
