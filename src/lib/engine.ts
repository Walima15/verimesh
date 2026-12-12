import type { Worker, WorkerResult, VerificationReport } from "./types";
import { decompose } from "./decompose";
import { scoreSubClaim, buildMatrix, aggregate, collectCitations } from "./consensus";

function reportId(): string {
  return "vm_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

export interface VerifyOptions {
  maxSubClaims?: number;
  /** Inject workers for testing; defaults to the live active set. */
  workers?: Worker[];
}

/**
 * Full verification pipeline: decompose -> fan out across workers in parallel ->
 * score consensus per sub-claim -> aggregate verdict. A worker that throws is
 * captured as a failed WorkerResult so one bad route never sinks the report.
 */
export async function verify(input: string, opts: VerifyOptions = {}): Promise<VerificationReport> {
  const start = Date.now();
  const text = (input || "").trim();
  if (!text) throw new Error("Empty input");

  const subClaims = decompose(text, opts.maxSubClaims ?? 6);
  const workers = opts.workers ?? (await import("./workers")).activeWorkers();

  const results: WorkerResult[] = await Promise.all(
    workers.map(async (w) => {
      try {
        return await w.run(subClaims);
      } catch (e) {
        return {
          id: w.id, label: w.label, routeKind: w.routeKind, route: w.label,
          ok: false, latencyMs: 0, evidence: [],
          error: e instanceof Error ? e.message : String(e),
        } as WorkerResult;
      }
    })
  );

  const consensus = subClaims.map((s) => scoreSubClaim(s, results));
  const { verdict, confidence } = aggregate(consensus);
  const matrix = buildMatrix(subClaims, results);
  const citations = collectCitations(results);
  const routesUsed = results.filter((r) => r.ok).map((r) => r.route);

  return {
    id: reportId(),
    input: text,
    createdAt: new Date().toISOString(),
    verdict,
    confidence,
    subClaims: consensus,
    workers: results,
    matrix,
    citations,
    routesUsed,
    elapsedMs: Date.now() - start,
  };
}
