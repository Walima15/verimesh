import { TelemetryBar } from "@/components/TelemetryBar";
import { Verifier } from "@/components/Verifier";

export default function HomePage() {
  return (
    <div className="min-h-screen">
      <TelemetryBar />
      <header className="mx-auto max-w-6xl px-4 pt-10 pb-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-[var(--color-muted)]">Bittensor · Track 3 · Multi-subnet</div>
            <h1 className="mt-2 font-serif text-4xl md:text-5xl font-semibold tracking-tight text-[var(--color-ink)]">
              Veri<span className="text-[var(--color-emerald)]">Mesh</span>
            </h1>
            <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-[var(--color-ink-soft)]">
              Decentralized fact-checking and due-diligence copilot. Paste a claim. VeriMesh reads the live subnet directory through SN19 blockmachine, checks free public sources, and calls keyed subnet adapters only when a key is supplied for that request. Every worker is labelled with the route that actually answered.
            </p>
          </div>
          <div className="rounded-xl border border-[var(--color-line)] bg-white px-4 py-3 text-right shadow-sm">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--color-muted)]">Hackathon</div>
            <div className="text-sm font-semibold">2026 Bittensor Global</div>
            <div className="font-mono text-[11px] text-[var(--color-muted)]">due 19 Jan 2027 · 17:59 CAT</div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-16">
        <Verifier />
      </main>

      <footer className="border-t border-[var(--color-line)] bg-white/60">
        <div className="mx-auto max-w-6xl px-4 py-6 flex flex-wrap gap-4 justify-between text-xs text-[var(--color-muted)]">
          <div>VeriMesh · Track 3 · SN19 directory reads · SN75 model checks when claimed · keyed subnet adapters · public sources always on</div>
          <div className="font-mono">POST /api/verify · GET /api/network · GET /api/benchmark</div>
        </div>
      </footer>
    </div>
  );
}
