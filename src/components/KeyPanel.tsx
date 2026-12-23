"use client";

export interface SessionKeys {
  chutes: string;
  desearch: string;
  sybil: string;
  kitani: string;
  corcel: string;
}

export const EMPTY_KEYS: SessionKeys = { chutes: "", desearch: "", sybil: "", kitani: "", corcel: "" };

const FIELDS: { id: keyof SessionKeys; label: string; hint: string }[] = [
  { id: "chutes", label: "Chutes SN64", hint: "Inference key from chutes.ai" },
  { id: "desearch", label: "Desearch SN22", hint: "Search key from desearch.ai" },
  { id: "sybil", label: "Sybil / Targon SN4", hint: "Inference key from sybil.com" },
  { id: "kitani", label: "Kitani SN132", hint: "Inference key from kitani.ai" },
  { id: "corcel", label: "Corcel gateway", hint: "Optional; subnet mapping is not confirmed" },
];

export function keyHeaders(keys: SessionKeys): Record<string, string> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (keys.chutes.trim()) headers["x-verimesh-chutes-key"] = keys.chutes.trim();
  if (keys.desearch.trim()) headers["x-verimesh-desearch-key"] = keys.desearch.trim();
  if (keys.sybil.trim()) headers["x-verimesh-sybil-key"] = keys.sybil.trim();
  if (keys.kitani.trim()) headers["x-verimesh-kitani-key"] = keys.kitani.trim();
  if (keys.corcel.trim()) headers["x-verimesh-corcel-key"] = keys.corcel.trim();
  return headers;
}

export function KeyPanel({ keys, onChange }: { keys: SessionKeys; onChange: (next: SessionKeys) => void }) {
  return (
    <details className="rounded-xl border border-[var(--color-line)] bg-[var(--color-paper)] p-3">
      <summary className="cursor-pointer text-sm font-medium text-[var(--color-ink)]">
        Bring your own subnet keys
        <span className="ml-2 font-normal text-[var(--color-muted)]">used for this request only · never stored or logged</span>
      </summary>
      <p className="mt-2 text-xs leading-relaxed text-[var(--color-ink-soft)]">
        SN19 RPC and the Hippius SN75 model index run without a key. Inference and search still need a key you already hold. VeriMesh sends that key only on this verification request and does not write it to disk, cookies, or local storage.
      </p>
      <div className="mt-3 grid gap-2 md:grid-cols-2">
        {FIELDS.map((field) => (
          <label key={field.id} className="block text-xs">
            <span className="font-medium text-[var(--color-ink-soft)]">{field.label}</span>
            <input
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={keys[field.id]}
              placeholder={field.hint}
              onChange={(e) => onChange({ ...keys, [field.id]: e.target.value })}
              className="mt-1 w-full rounded-md border border-[var(--color-line)] bg-white px-2 py-1.5 font-mono text-[12px] focus:outline-none focus:ring-2 focus:ring-[var(--color-emerald)]/30"
            />
          </label>
        ))}
      </div>
    </details>
  );
}
