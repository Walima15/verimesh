"use client";
import { useEffect, useState } from "react";

interface BenchRow {
  id: string;
  claim: string;
  expect: string;
  verdict: string;
  confidence: number;
  pass: boolean;
  elapsedMs: number;
  subnetWorkersRan: string[];
  routesUsed: string[];
}

interface BenchFile {
  measuredAt: string;
  mode: string;
  claims: number;
  passed: number;
  failed: number;
  medianLatencyMs: number;
  subnetWorkersRan: string[];
  subnetNetuidsRan?: number[];
  rows: BenchRow[];
  notes: string[];
}

export function BenchmarkPanel() {
  const [data, setData] = useState<BenchFile | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/benchmark")
      .then((r) => r.json())
      .then(setData)
      .catch((e) => setError(String(e)));
  }, []);

  if (error) return <section className="panel rounded-2xl p-5 text-sm text-[var(--color-terra)]">{error}</section>;
  if (!data) return <section className="panel rounded-2xl p-5 text-sm text-[var(--color-muted)]">Loading measured benchmark…</section>;

  return (
    <section className="panel rounded-2xl p-5 space-y-4">
      <div>
        <h2 className="font-serif text-2xl font-semibold tracking-tight">Measured benchmark</h2>
        <p className="mt-1 text-sm text-[var(--color-ink-soft)]">
          These figures come from a live keyless run of the labelled claim set. They are not estimates.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-5">
        <Stat label="Measured" value={data.measuredAt ? new Date(data.measuredAt).toISOString().slice(0, 16).replace("T", " ") + " UTC" : "—"} />
        <Stat label="Passed" value={data.passed + " / " + data.claims} />
        <Stat label="Median latency" value={data.medianLatencyMs + " ms"} />
        <Stat label="Subnet workers" value={data.subnetWorkersRan.length ? data.subnetWorkersRan.join(", ") : "none without keys"} />
        <Stat label="Subnet netuids" value={data.subnetNetuidsRan?.length ? data.subnetNetuidsRan.map((n) => "SN" + n).join(", ") : "none"} />
      </div>
      <ul className="space-y-1 text-xs text-[var(--color-muted)]">
        {data.notes.map((n) => <li key={n}>{n}</li>)}
      </ul>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-[var(--color-line)] text-[var(--color-muted)] font-mono">
              <th className="py-2 pr-2">ID</th>
              <th className="py-2 pr-2">Expect</th>
              <th className="py-2 pr-2">Verdict</th>
              <th className="py-2 pr-2">Pass</th>
              <th className="py-2">Claim</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row) => (
              <tr key={row.id} className="border-b border-[var(--color-line)]/70 align-top">
                <td className="py-2 pr-2 font-mono">{row.id}</td>
                <td className="py-2 pr-2">{row.expect}</td>
                <td className="py-2 pr-2">{row.verdict} · {row.confidence}%</td>
                <td className={"py-2 pr-2 font-medium " + (row.pass ? "text-[var(--color-emerald)]" : "text-[var(--color-terra)]")}>{row.pass ? "pass" : "fail"}</td>
                <td className="py-2">{row.claim}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-[var(--color-line)] bg-[var(--color-paper)] p-3">
      <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--color-muted)]">{label}</div>
      <div className="mt-1 text-sm font-semibold">{value}</div>
    </div>
  );
}
