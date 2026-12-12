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
              Decentralized fact-checking & due-diligence copilot. Paste a claim — VeriMesh queries independent Bittensor inference/search subnets (when keyed) and free public sources in parallel, then scores consensus, contradictions, and citations.
            </p>
          </div>
          <div className="rounded-xl border border-[var(--color-line)] bg-white px-4 py-3 text-right shadow-sm">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--color-muted)]">Hackathon</div>
            <div className="text-sm font-semibold">2026 Bittensor Global</div>
            <div className="font-mono text-[11px] text-[var(--color-muted)]">due 12 Jan 2027 · HackQuest</div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-16">
        <Verifier />
      </main>

      <footer className="border-t border-[var(--color-line)] bg-white/60">
        <div className="mx-auto max-w-6xl px-4 py-6 flex flex-wrap gap-4 justify-between text-xs text-[var(--color-muted)]">
          <div>VeriMesh · built for Track 3 (Build with Bittensor Subnets) · free Finney RPC + plug-and-play Chutes / Corcel / Desearch</div>
          <div className="font-mono">POST /api/verify · GET /api/network</div>
        </div>
      </footer>
    </div>
  );
}
