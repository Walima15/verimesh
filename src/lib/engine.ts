import { createHash } from "node:crypto";
import type { Worker, WorkerContext, WorkerResult, VerificationReport } from "./types";
import { decompose } from "./decompose";
import { scoreSubClaim, buildMatrix, aggregate, collectCitations } from "./consensus";
import { redactSecrets } from "./keys";

function reportId(): string {
  return "vm_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

export interface VerifyOptions {
  maxSubClaims?: number;
  /** Inject workers for testing; defaults to the live worker set, including skipped subnet adapters. */
  workers?: Worker[];
  context?: WorkerContext;
}

function receiptFor(report: Omit<VerificationReport, "receipt">): string {
  const canonical = JSON.stringify({
    input: report.input,
    verdict: report.verdict,
    confidence: report.confidence,
    citations: report.citations.map((c) => c.url),
    routes: report.workers.map((w) => ({ id: w.id, route: w.route, status: w.status || (w.ok ? "ok" : "failed") })),
  });
  return createHash("sha256").update(canonical).digest("hex");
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
  const workers = opts.workers ?? (await import("./workers")).ALL_WORKERS;
  const ctx = opts.context;

  const results: WorkerResult[] = await Promise.all(
    workers.map(async (w) => {
      try {
        const result = await w.run(subClaims, ctx);
        if (result.error && ctx) result.error = redactSecrets(result.error, ctx.keys);
        return result;
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        return {
          id: w.id, label: w.label, routeKind: w.routeKind, route: w.label,
          ok: false, latencyMs: 0, evidence: [],
          status: /timeout|aborted/i.test(message) ? "timeout" : "failed",
          error: ctx ? redactSecrets(message, ctx.keys) : message,
          netuid: w.netuid,
        } as WorkerResult;
      }
    })
  );

  const consensus = subClaims.map((s) => scoreSubClaim(s, results));
  const { verdict, confidence } = aggregate(consensus);
  const matrix = buildMatrix(subClaims, results);
  const citations = collectCitations(results);
  const routesUsed = results.filter((r) => r.ok).map((r) => r.route);
  const subnetWorkersRan = results.filter((r) => r.ok && r.routeKind === "bittensor-subnet").map((r) => r.id);
  const subnetNetuidsRan = [...new Set(results.filter((r) => r.ok && r.routeKind === "bittensor-subnet" && r.netuid).map((r) => r.netuid as number))];

  const report: VerificationReport = {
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
    subnetWorkersRan,
    subnetNetuidsRan,
  };
  report.receipt = receiptFor(report);
  return report;
}
