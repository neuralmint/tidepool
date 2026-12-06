/**
 * Two-layer cache: in-process memory + JSON on disk, with stale-while-revalidate.
 *
 * Long-tail data changes quickly but public API quotas are small, so a warm
 * disk cache keeps the UI instant and lets a demo survive a rate limit without
 * ever inventing data: stale entries are served with `stale: true` so the UI
 * can label them.
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

export interface CacheOptions {
  ttlMs: number;
  /** How long past expiry a value may still be served when the loader fails. */
  staleMs?: number;
  /** Skip the in-memory layer (useful for cross-process warmers). */
  noMemory?: boolean;
}

export interface CacheHit<T> {
  value: T;
  fetchedAt: string;
  stale: boolean;
}

interface Entry<T> {
  payload: T;
  fetchedAt: number;
  expiresAt: number;
  staleUntil: number;
}

interface CacheState {
  memory: Map<string, Entry<unknown>>;
  inflight: Map<string, Promise<CacheHit<unknown>>>;
}

const globalRef = globalThis as typeof globalThis & { __tidepoolCache?: CacheState };
function state(): CacheState {
  globalRef.__tidepoolCache ??= { memory: new Map(), inflight: new Map() };
  return globalRef.__tidepoolCache;
}

export function dataDir(): string {
  if (process.env.TIDEPOOL_DATA_DIR) return path.resolve(process.env.TIDEPOOL_DATA_DIR);
  // Serverless platforms ship a read-only project directory; /tmp is the only
  // writable location and is per-instance. Cache writes are best-effort.
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) return path.join("/tmp", "tidepool");
  return path.join(process.cwd(), "data");
}

function cacheDir(): string {
  return path.join(dataDir(), "cache");
}

function fileFor(key: string): string {
  return path.join(cacheDir(), `${createHash("sha256").update(key).digest("hex").slice(0, 32)}.json`);
}

async function readDisk<T>(key: string): Promise<Entry<T> | null> {
  try {
    const raw = await readFile(fileFor(key), "utf8");
    const parsed = JSON.parse(raw) as Entry<T> & { key?: string };
    if (typeof parsed?.fetchedAt !== "number" || typeof parsed?.expiresAt !== "number") return null;
    return parsed as Entry<T>;
  } catch {
    return null;
  }
}

async function writeDisk<T>(key: string, entry: Entry<T>): Promise<void> {
  try {
    await mkdir(cacheDir(), { recursive: true });
    const target = fileFor(key);
    const tmp = `${target}.${process.pid}.${Date.now()}.tmp`;
    await writeFile(tmp, JSON.stringify({ key, ...entry }), "utf8");
    await rename(tmp, target);
  } catch {
    // A read-only filesystem must not take the app down; memory still works.
  }
}

function fresh<T>(entry: Entry<T>, now: number): boolean {
  return entry.expiresAt > now;
}

export async function cached<T>(key: string, options: CacheOptions, loader: () => Promise<T>): Promise<CacheHit<T>> {
  const { ttlMs, staleMs = ttlMs * 6, noMemory = false } = options;
  const now = Date.now();

  if (!noMemory) {
    const hit = state().memory.get(key) as Entry<T> | undefined;
    if (hit && fresh(hit, now)) return { value: hit.payload, fetchedAt: new Date(hit.fetchedAt).toISOString(), stale: false };
  }

  const pending = state().inflight.get(key);
  if (pending) return pending as Promise<CacheHit<T>>;

  const task = (async (): Promise<CacheHit<T>> => {
    const disk = await readDisk<T>(key);
    if (disk && fresh(disk, now)) {
      if (!noMemory) state().memory.set(key, disk);
      return { value: disk.payload, fetchedAt: new Date(disk.fetchedAt).toISOString(), stale: false };
    }

    try {
      const value = await loader();
      const entry: Entry<T> = {
        payload: value,
        fetchedAt: Date.now(),
        expiresAt: Date.now() + ttlMs,
        staleUntil: Date.now() + ttlMs + staleMs,
      };
      if (!noMemory) state().memory.set(key, entry);
      await writeDisk(key, entry);
      return { value, fetchedAt: new Date(entry.fetchedAt).toISOString(), stale: false };
    } catch (err) {
      if (disk && Date.now() < disk.staleUntil) {
        if (!noMemory) state().memory.set(key, disk);
        return { value: disk.payload, fetchedAt: new Date(disk.fetchedAt).toISOString(), stale: true };
      }
      throw err;
    }
  })();

  state().inflight.set(key, task as Promise<CacheHit<unknown>>);
  try {
    return await task;
  } finally {
    state().inflight.delete(key);
  }
}

export function clearMemoryCache(): void {
  state().memory.clear();
}

/** Test/download helper: cached keys currently in memory. */
export function memoryKeys(): string[] {
  return [...state().memory.keys()];
}
