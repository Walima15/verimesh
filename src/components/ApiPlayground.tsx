"use client";
import { useState } from "react";
import { keyHeaders, type SessionKeys } from "./KeyPanel";

const CURL = `curl -s -X POST https://YOUR_HOST/api/verify \\
  -H 'content-type: application/json' \\
  -H 'x-verimesh-desearch-key: YOUR_KEY' \\
  -d '{"claim":"Bittensor subnet 64 is Chutes."}'`;

const TS = `const res = await fetch("/api/verify", {
  method: "POST",
  headers: {
    "content-type": "application/json",
    "x-verimesh-chutes-key": process.env.CHUTES_API_KEY || "",
  },
  body: JSON.stringify({ claim: "Water boils at 100°C at 1 atm." }),
});
const report = await res.json();
console.log(report.verdict, report.confidence, report.receipt);`;

export function ApiPlayground({ keys }: { keys: SessionKeys }) {
  const [claim, setClaim] = useState("Bittensor subnet 64 is Chutes. Subnet 22 is Desearch.");
  const [out, setOut] = useState<string>("");
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true); setOut("");
    try {
      const res = await fetch("/api/verify", {
        method: "POST",
        headers: keyHeaders(keys),
        body: JSON.stringify({ claim }),
      });
      const json = await res.json();
      setOut(JSON.stringify(json, null, 2));
    } catch (e) {
      setOut(String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel rounded-2xl p-5 space-y-5">
      <div>
        <h3 className="font-serif text-xl font-semibold">Developer API</h3>
        <p className="text-sm text-[var(--color-ink-soft)] mt-1">
          <code className="font-mono text-[12px] bg-[var(--color-paper-2)] px-1.5 py-0.5 rounded">POST /api/verify</code>
          {" "}returns a structured VerificationReport. Optional subnet keys go in request headers and are not stored. Agents can call the same endpoint.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--color-muted)] mb-1">curl</div>
          <pre className="rounded-lg bg-[var(--color-slate)] text-[#E5E7EB] p-3 text-[11px] overflow-x-auto font-mono leading-relaxed">{CURL}</pre>
        </div>
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--color-muted)] mb-1">TypeScript</div>
          <pre className="rounded-lg bg-[var(--color-slate)] text-[#E5E7EB] p-3 text-[11px] overflow-x-auto font-mono leading-relaxed">{TS}</pre>
        </div>
      </div>

      <div>
        <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--color-muted)] mb-1">Live playground</div>
        <textarea
          value={claim}
          onChange={(e) => setClaim(e.target.value)}
          rows={3}
          className="w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-paper)] p-3 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[var(--color-emerald)]/30"
        />
        <button
          onClick={run}
          disabled={busy || !claim.trim()}
          className="mt-2 rounded-md bg-[var(--color-ink)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--color-slate)] disabled:opacity-50"
        >
          {busy ? "Verifying…" : "Run POST /api/verify"}
        </button>
        {out && (
          <pre className="mt-3 max-h-80 overflow-auto rounded-lg bg-[var(--color-paper-2)] p-3 text-[11px] font-mono">{out}</pre>
        )}
      </div>
    </section>
  );
}
