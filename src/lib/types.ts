// Core shared types for VeriMesh verification engine.
export type Verdict = "Verified" | "Partially Supported" | "Contested" | "Unverified";
export type Stance = "support" | "contradict" | "neutral";
export type RouteKind = "bittensor-subnet" | "public-source";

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
}

export interface MatrixCell {
  stance: Stance;
  weight: number;
}

export interface Worker {
  id: string;
  label: string;
  routeKind: RouteKind;
  available(): boolean;
  run(subClaims: SubClaim[]): Promise<WorkerResult>;
}
