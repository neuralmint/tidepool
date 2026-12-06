/**
 * HTTP client with per-origin politeness gates, timeouts and 429/5xx retries.
 *
 * CoinGecko's keyless tiers are strict (single-digit requests per minute for
 * /api/v3, ~30/min for the DEX API), so every outbound request goes through a
 * per-origin queue. Failures surface as typed errors the UI can explain.
 */

export class HttpError extends Error {
  status: number;
  url: string;
  body: string;

  constructor(message: string, status: number, url: string, body: string) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.url = url;
    this.body = body;
  }
}

interface Gate {
  /** Earliest wall-clock time the next request may start. */
  nextAt: number;
  intervalMs: number;
  cooldownUntil: number;
}

const globalRef = globalThis as typeof globalThis & { __tidepoolGates?: Map<string, Gate> };
function gateStore(): Map<string, Gate> {
  globalRef.__tidepoolGates ??= new Map();
  return globalRef.__tidepoolGates;
}

function gateFor(origin: string, perMinute: number): Gate {
  const gates = gateStore();
  let gate = gates.get(origin);
  if (!gate) {
    gate = { nextAt: 0, intervalMs: Math.ceil(60_000 / Math.max(1, perMinute)), cooldownUntil: 0 };
    gates.set(origin, gate);
  }
  return gate;
}

async function schedule(origin: string, perMinute: number): Promise<void> {
  const gate = gateFor(origin, perMinute);
  const now = Date.now();
  const start = Math.max(now, gate.nextAt, gate.cooldownUntil);
  gate.nextAt = start + gate.intervalMs;
  if (start > now) {
    const { promise, resolve } = Promise.withResolvers<void>();
    setTimeout(resolve, start - now);
    await promise;
  }
}

export interface FetchJsonOptions {
  headers?: Record<string, string>;
  timeoutMs?: number;
  retries?: number;
  /** Requests per minute for this origin. */
  perMinute?: number;
  label?: string;
  signal?: AbortSignal;
  method?: "GET" | "POST";
  body?: unknown;
}

const DEFAULT_TIMEOUT = 15_000;

function retryDelay(attempt: number, retryAfter: string | null): number {
  const header = retryAfter ? Number(retryAfter) : NaN;
  if (Number.isFinite(header) && header > 0) return Math.min(header * 1000, 20_000);
  return Math.min(1500 * 2 ** attempt, 12_000);
}

export async function fetchJson<T>(url: string, opts: FetchJsonOptions = {}): Promise<T> {
  const { headers = {}, timeoutMs = DEFAULT_TIMEOUT, retries = 2, perMinute = 20, label = "request" } = opts;
  const origin = new URL(url).origin;
  const attempts = retries + 1;
  let lastError: Error = new HttpError(`${label} failed`, 0, url, "");

  for (let attempt = 0; attempt < attempts; attempt++) {
    await schedule(origin, perMinute);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const onAbort = () => controller.abort();
    opts.signal?.addEventListener("abort", onAbort, { once: true });
    try {
      const res = await fetch(url, {
        method: opts.method ?? "GET",
        body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
        headers: {
          accept: "application/json",
          "user-agent": "Tidepool/1.0 (+long-tail Solana analytics)",
          ...(opts.body === undefined ? {} : { "content-type": "application/json" }),
          ...headers,
        },
        signal: controller.signal,
        cache: "no-store",
      });
      if (res.ok) {
        return (await res.json()) as T;
      }
      const body = (await res.text().catch(() => "")).slice(0, 500);
      lastError = new HttpError(`${label} returned HTTP ${res.status}`, res.status, url, body);
      if (res.status === 429) {
        const gate = gateFor(origin, perMinute);
        gate.cooldownUntil = Date.now() + retryDelay(attempt, res.headers.get("retry-after"));
      } else if (res.status < 500 && res.status !== 408) {
        throw lastError;
      }
    } catch (err) {
      if (err instanceof HttpError) throw err;
      const message = err instanceof Error ? err.message : String(err);
      lastError = new HttpError(`${label} failed: ${message}`, 0, url, "");
    } finally {
      clearTimeout(timer);
      opts.signal?.removeEventListener("abort", onAbort);
    }
    if (attempt < attempts - 1) {
      const gate = gateStore().get(origin);
      if (gate) gate.cooldownUntil = Math.max(gate.cooldownUntil, Date.now() + retryDelay(attempt, null));
    }
  }
  throw lastError;
}

/** Test seam: forget all politeness state. */
export function resetRateGates(): void {
  gateStore().clear();
}
