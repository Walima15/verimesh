"use client";
import type { VerificationReport, Verdict } from "@/lib/types";

function verdictClass(v: Verdict) {
  if (v === "Verified") return "verdict-verified";
  if (v === "Partially Supported") return "verdict-partial";
  if (v === "Contested") return "verdict-contested";
  return "verdict-unverified";
}

function cellClass(stance: string) {
  if (stance === "support") return "cell-support";
  if (stance === "contradict") return "cell-contradict";
  return "cell-neutral";
}

function toMarkdown(r: VerificationReport): string {
  const lines = [
    "# VeriMesh Report — " + r.verdict + " (" + r.confidence + "%)",
    "",
    "> " + r.input.replace(/\n/g, " "),
    "",
    "- **Report ID:** " + r.id,
    "- **Created:** " + r.createdAt,
    "- **Elapsed:** " + r.elapsedMs + "ms",
    "- **Routes:** " + (r.routesUsed.join("; ") || "none"),
    "",
    "## Sub-claims",
  ];
  for (const s of r.subClaims) {
    lines.push("- **" + s.stance.toUpperCase() + "** (" + s.confidence + "%): " + s.subClaim.text);
  }
  lines.push("", "## Citations");
  for (const c of r.citations) lines.push("- [" + c.title + "](" + c.url + ")" + (c.snippet ? " — " + c.snippet : ""));
  return lines.join("\n");
}

export function ReportView({ report }: { report: VerificationReport }) {
  async function copy(kind: "md" | "json") {
    const text = kind === "md" ? toMarkdown(report) : JSON.stringify(report, null, 2);
    await navigator.clipboard.writeText(text);
  }

  return (
    <section className="rounded-2xl border border-[var(--color-line)] bg-white shadow-sm overflow-hidden">
      <header className="flex flex-wrap items-center gap-3 border-b border-[var(--color-line)] px-5 py-4">
        <span className={"rounded-full px-3 py-1 text-xs font-semibold tracking-wide uppercase " + verdictClass(report.verdict)}>
          {report.verdict}
        </span>
        <div className="font-mono text-2xl font-semibold tracking-tight">{report.confidence}<span className="text-sm text-[var(--color-muted)]">%</span></div>
        <div className="text-sm text-[var(--color-muted)]">Consensus Confidence</div>
        <div className="ml-auto flex gap-2">
          <button onClick={() => copy("md")} className="rounded-md border border-[var(--color-line)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--color-paper)]">Copy Markdown</button>
          <button onClick={() => copy("json")} className="rounded-md border border-[var(--color-line)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--color-paper)]">Copy JSON</button>
        </div>
      </header>

      <div className="grid gap-6 p-5 md:grid-cols-5">
        <div className="md:col-span-3 space-y-4">
          <div>
            <h3 className="font-serif text-lg font-semibold mb-2">Sub-claims</h3>
            <ul className="space-y-2">
              {report.subClaims.map((s) => (
                <li key={s.subClaim.index} className="rounded-lg border border-[var(--color-line)] bg-[var(--color-paper)] p-3">
                  <div className="flex items-center gap-2 mb-1">
                    <span className={"text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded " + verdictClass(
                      s.stance === "support" ? "Verified" : s.stance === "contradict" ? "Contested" : "Unverified"
                    )}>{s.stance}</span>
                    <span className="font-mono text-[11px] text-[var(--color-muted)]">{s.confidence}%</span>
                  </div>
                  <p className="text-sm leading-relaxed">{s.subClaim.text}</p>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="font-serif text-lg font-semibold mb-2">Agreement Matrix</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead>
                  <tr className="border-b border-[var(--color-line)] text-[var(--color-muted)]">
                    <th className="py-2 pr-2">Claim</th>
                    {report.workers.map((w) => (
                      <th key={w.id} className="py-2 px-1 font-medium" title={w.route}>{w.id}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {report.matrix.map((row, i) => (
                    <tr key={i} className="border-b border-[var(--color-line)]/60">
                      <td className="py-2 pr-2 max-w-[180px] truncate" title={report.subClaims[i]?.subClaim.text}>#{i + 1}</td>
                      {row.map((cell, j) => (
                        <td key={j} className="py-1.5 px-1">
                          <span className={"inline-block h-5 w-5 rounded " + cellClass(cell.stance)} title={cell.stance + " · " + cell.weight.toFixed(2)} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-[11px] text-[var(--color-muted)]">Green = support · Red = contradict · Grey = neutral / no signal</p>
          </div>
        </div>

        <div className="md:col-span-2 space-y-4">
          <div>
            <h3 className="font-serif text-lg font-semibold mb-2">Workers & Latency</h3>
            <ul className="space-y-2">
              {report.workers.map((w) => (
                <li key={w.id} className="rounded-lg border border-[var(--color-line)] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-medium">{w.label}</div>
                      <div className="font-mono text-[10px] text-[var(--color-muted)]">{w.route}</div>
                    </div>
                    <div className="text-right">
                      <div className={"text-[10px] uppercase tracking-wider " + (w.ok ? "text-[var(--color-emerald)]" : "text-[var(--color-terra)]")}>{w.ok ? "ok" : "fail"}</div>
                      <div className="font-mono text-xs">{w.latencyMs}ms</div>
                    </div>
                  </div>
                  {w.routeKind === "bittensor-subnet" && (
                    <div className="mt-1.5 inline-block rounded bg-[var(--color-emerald-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--color-emerald)]">Bittensor subnet</div>
                  )}
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="font-serif text-lg font-semibold mb-2">Citations</h3>
            {report.citations.length === 0 ? (
              <p className="text-sm text-[var(--color-muted)]">No clickable citations returned for this run.</p>
            ) : (
              <ul className="space-y-2">
                {report.citations.map((c) => (
                  <li key={c.url} className="text-sm">
                    <a href={c.url} target="_blank" rel="noreferrer" className="font-medium text-[var(--color-emerald)] underline-offset-2 hover:underline">{c.title}</a>
                    {c.snippet && <p className="text-[12px] text-[var(--color-muted)] mt-0.5 line-clamp-2">{c.snippet}</p>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
