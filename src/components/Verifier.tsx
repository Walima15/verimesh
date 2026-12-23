"use client";
import { useState } from "react";
import type { VerificationReport } from "@/lib/types";
import { SAMPLE_CLAIMS } from "@/lib/samples";
import { ReportView } from "./ReportView";
import { ApiPlayground } from "./ApiPlayground";
import { BenchmarkPanel } from "./BenchmarkPanel";
import { RubricPanel } from "./RubricPanel";
import { EMPTY_KEYS, KeyPanel, keyHeaders, type SessionKeys } from "./KeyPanel";

type Tab = "verify" | "benchmark" | "rubric" | "api";

export function Verifier() {
  const [tab, setTab] = useState<Tab>("verify");
  const [claim, setClaim] = useState<string>(SAMPLE_CLAIMS[0].text);
  const [keys, setKeys] = useState<SessionKeys>(EMPTY_KEYS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<VerificationReport | null>(null);

  async function run(text?: string) {
    const input = (text ?? claim).trim();
    if (!input) return;
    setBusy(true); setError(null);
    try {
      const res = await fetch("/api/verify", {
        method: "POST",
        headers: keyHeaders(keys),
        body: JSON.stringify({ claim: input }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Verification failed");
      setReport(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: "verify", label: "Verify" },
    { id: "benchmark", label: "Benchmark" },
    { id: "rubric", label: "Rubric & GTM" },
    { id: "api", label: "API Playground" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-1 rounded-lg border border-[var(--color-line)] bg-white p-1 w-fit">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={"rounded-md px-4 py-1.5 text-sm font-medium " + (tab === t.id ? "bg-[var(--color-ink)] text-white" : "text-[var(--color-ink-soft)] hover:bg-[var(--color-paper)]")}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "api" ? (
        <ApiPlayground keys={keys} />
      ) : tab === "benchmark" ? (
        <BenchmarkPanel />
      ) : tab === "rubric" ? (
        <RubricPanel />
      ) : (
        <>
          <section className="panel rounded-2xl p-5 space-y-4">
            <div>
              <h2 className="font-serif text-2xl font-semibold tracking-tight">Paste a claim, headline, or pitch</h2>
              <p className="mt-1 text-sm text-[var(--color-ink-soft)]">
                VeriMesh decomposes the input into atomic sub-claims, reads the live directory through SN19, checks Base or Ethereum state through SN19 when the claim needs it, checks the Hippius index when the claim names a stored model, and calls keyed subnet adapters only when a key is present. The report records the route that actually answered.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {SAMPLE_CLAIMS.map((s) => (
                <button
                  key={s.id}
                  onClick={() => { setClaim(s.text); run(s.text); }}
                  className="rounded-full border border-[var(--color-line)] bg-[var(--color-paper)] px-3 py-1 text-xs font-medium hover:border-[var(--color-ink)]"
                >
                  {s.label}
                </button>
              ))}
            </div>

            <textarea
              value={claim}
              onChange={(e) => setClaim(e.target.value)}
              rows={5}
              placeholder="e.g. Bitcoin trades above $1,000,000 and Satoshi Nakamoto published the Bitcoin whitepaper in 2008."
              className="w-full rounded-xl border border-[var(--color-line)] bg-[var(--color-paper)] p-4 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-[var(--color-emerald)]/30"
            />

            <KeyPanel keys={keys} onChange={setKeys} />

            <div className="flex items-center gap-3">
              <button
                onClick={() => run()}
                disabled={busy || !claim.trim()}
                className="rounded-lg bg-[var(--color-emerald)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#047857] disabled:opacity-50"
              >
                {busy ? "Orchestrating workers…" : "Run verification"}
              </button>
              {busy && <span className="font-mono text-xs text-[var(--color-muted)]">fan-out in progress</span>}
              {error && <span className="text-sm text-[var(--color-terra)]">{error}</span>}
            </div>
          </section>

          {report && <ReportView report={report} />}
        </>
      )}
    </div>
  );
}
