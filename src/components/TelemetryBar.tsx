"use client";
import { useEffect, useState } from "react";

interface Subnet { netuid: number; name: string; role: string; note: string; adapter?: string }
interface Network {
  rpc: string; blockNumber: number | null; isSyncing: boolean | null; peers: number | null;
  latencyMs: number; healthy: boolean; subnets: Subnet[]; checkedAt: string; error?: string;
  activeWorkers?: { id: string; label: string; routeKind: string }[];
}

export function TelemetryBar() {
  const [net, setNet] = useState<Network | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () => fetch("/api/network").then((r) => r.json()).then((d) => { if (alive) setNet(d); }).catch(() => {});
    load();
    const id = setInterval(load, 30000);
    return () => { alive = false; clearInterval(id); };
  }, []);

  return (
    <div className="border-b border-[var(--color-line)] bg-white/70 backdrop-blur">
      <div className="mx-auto max-w-6xl px-4 py-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-[12px] font-mono text-[var(--color-ink-soft)]">
        <div className="flex items-center gap-2">
          <span className={"inline-block h-2 w-2 rounded-full " + (net?.healthy ? "bg-[var(--color-emerald)]" : "bg-[var(--color-terra)]")} />
          <span className="uppercase tracking-wider text-[11px] text-[var(--color-muted)]">Finney</span>
          <span>{net?.healthy ? "LIVE" : (net ? "OFFLINE" : "…")}</span>
        </div>
        <div><span className="text-[var(--color-muted)]">block</span> {net?.blockNumber?.toLocaleString() ?? "—"}</div>
        <div><span className="text-[var(--color-muted)]">peers</span> {net?.peers ?? "—"}</div>
        <div><span className="text-[var(--color-muted)]">rpc</span> {net?.latencyMs ?? "—"}ms</div>
        <div className="ml-auto flex flex-wrap gap-1.5">
          {(net?.subnets || []).slice(0, 6).map((s) => (
            <span key={s.netuid} title={s.note} className="rounded border border-[var(--color-line)] bg-[var(--color-paper)] px-1.5 py-0.5 text-[10px] tracking-wide">
              SN{s.netuid} {s.name.split(" ")[0]}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
