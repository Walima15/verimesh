"use client";
import { useState } from "react";
import type { VerificationReport } from "@/lib/types";
import { SAMPLE_CLAIMS } from "@/lib/samples";
import { ReportView } from "./ReportView";
import { ApiPlayground } from "./ApiPlayground";

type Tab = "verify" | "api";

export function Verifier() {
  const [tab, setTab] = useState<Tab>("verify");
  const [claim, setClaim] = useState<string>(SAMPLE_CLAIMS[0].text);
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
        headers: { "content-type": "application/json" },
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

  return (
    <div className="space-y-6">
      <div className="flex gap-1 rounded-lg border border-[var(--color-line)] bg-white p-1 w-fit">
        {(["verify", "api"] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={"rounded-md px-4 py-1.5 text-sm font-medium capitalize " + (tab === t ? "bg-[var(--color-ink)] text-white" : "text-[var(--color-ink-soft)] hover:bg-[var(--color-paper)]")}
          >
            {t === "verify" ? "Verify" : "API Playground"}
          </button>
        ))}
      </div>

      {tab === "api" ? (
        <ApiPlayground />
      ) : (
        <>
          <section className="rounded-2xl border border-[var(--color-line)] bg-white shadow-sm p-5 space-y-4">
            <div>
              <h2 className="font-serif text-2xl font-semibold tracking-tight">Paste a claim, headline, or pitch</h2>
              <p className="mt-1 text-sm text-[var(--color-ink-soft)]">
                VeriMesh decomposes the input into atomic sub-claims, fans out across independent Bittensor subnet adapters and free public-source verifiers, then returns a Consensus Confidence Score with citations.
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

            <div className="flex items-center gap-3">
              <button
                onClick={() => run()}
                disabled={busy || !claim.trim()}
                className="rounded-lg bg-[var(--color-emerald)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#047857] disabled:opacity-50"
              >
                {busy ? "Orchestrating workers…" : "Run multi-subnet verification"}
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
