import type { AuthMode, SubnetKeys, WorkerContext } from "./types";

export const KEY_HEADERS = {
  chutes: "x-verimesh-chutes-key",
  desearch: "x-verimesh-desearch-key",
  corcel: "x-verimesh-corcel-key",
  sybil: "x-verimesh-sybil-key",
  kitani: "x-verimesh-kitani-key",
} as const;

const ENV_NAMES = {
  chutes: "CHUTES_API_KEY",
  desearch: "DESEARCH_API_KEY",
  corcel: "CORCEL_API_KEY",
  sybil: "SYBIL_API_KEY",
  kitani: "KITANI_API_KEY",
} as const;

type KeyName = keyof typeof KEY_HEADERS;

function clean(value: string | null | undefined): string | undefined {
  const trimmed = (value || "").trim();
  if (!trimmed || trimmed.length > 512) return undefined;
  return trimmed;
}

/** Resolve per-request keys first, then optional server env. Never log the values. */
export function resolveWorkerContext(headerGet: (name: string) => string | null): WorkerContext {
  const keys: SubnetKeys = {};
  const auth: WorkerContext["auth"] = {};
  (Object.keys(KEY_HEADERS) as KeyName[]).forEach((name) => {
    const fromRequest = clean(headerGet(KEY_HEADERS[name]));
    const fromEnv = clean(process.env[ENV_NAMES[name]]);
    if (fromRequest) {
      keys[name] = fromRequest;
      auth[name] = "request";
    } else if (fromEnv) {
      keys[name] = fromEnv;
      auth[name] = "env";
    }
  });
  return { keys, auth };
}

export function authFor(ctx: WorkerContext | undefined, name: KeyName): AuthMode {
  return ctx?.auth?.[name] || "none";
}

export function keyFor(ctx: WorkerContext | undefined, name: KeyName): string | undefined {
  return ctx?.keys?.[name];
}

/** Strip anything that looks like a bearer token or pasted key from an error string. */
export function redactSecrets(text: string, keys: SubnetKeys = {}): string {
  let out = text;
  for (const value of Object.values(keys)) {
    if (value && value.length >= 6) out = out.split(value).join("[redacted]");
  }
  return out.replace(/(bearer\s+)[a-z0-9._\-]+/gi, "$1[redacted]");
}
