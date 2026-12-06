/**
 * Watchlist / alert persistence. Single-user local app, so a JSON file with
 * atomic writes is enough — no database, no migrations, easy to inspect.
 * `TIDEPOOL_DATA_DIR` relocates it (tests use a temp directory).
 */
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { dataDir } from "@/lib/cache";
import type { AlertEvent, AlertRules, StoreFile, WatchItem } from "@/lib/types";

export const DEFAULT_RULES: AlertRules = {
  pumpPct: 25,
  dumpPct: 25,
  liquidityDropPct: 30,
  volumeSpikeX: 3,
  cooldownMinutes: 60,
};

const MAX_ALERTS = 300;

function storePath(): string {
  return path.join(dataDir(), "store.json");
}

function emptyStore(): StoreFile {
  return { version: 1, watchlist: [], rules: { ...DEFAULT_RULES }, alerts: [] };
}

function sanitize(raw: unknown): StoreFile {
  const store = emptyStore();
  if (!raw || typeof raw !== "object") return store;
  const candidate = raw as Partial<StoreFile>;
  if (Array.isArray(candidate.watchlist)) {
    store.watchlist = candidate.watchlist.filter(
      (item): item is WatchItem =>
        Boolean(item) && typeof item.address === "string" && item.address.length >= 32 && Boolean(item.baseline),
    );
  }
  if (candidate.rules && typeof candidate.rules === "object") {
    store.rules = { ...DEFAULT_RULES, ...candidate.rules };
  }
  if (Array.isArray(candidate.alerts)) {
    store.alerts = candidate.alerts.filter((alert): alert is AlertEvent => Boolean(alert) && typeof alert.id === "string");
  }
  return store;
}

/**
 * Read-only filesystems (e.g. a serverless host) cannot persist the JSON file.
 * Keep an in-process copy keyed by store path so the demo still works for the
 * life of that instance; the README states this limitation.
 */
const memoryStores = new Map<string, StoreFile>();

let queue: Promise<unknown> = Promise.resolve();

/** Serialise every read-modify-write so concurrent requests cannot clobber. */
export function mutateStore<T>(fn: (store: StoreFile) => T | Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const store = await readStoreFile();
    const result = await fn(store);
    store.alerts = store.alerts.slice(0, MAX_ALERTS);
    await writeStoreFile(store);
    return result;
  });
  queue = run.catch(() => undefined);
  return run;
}

async function readStoreFile(): Promise<StoreFile> {
  const cached = memoryStores.get(storePath());
  if (cached) return cached;
  try {
    const parsed = sanitize(JSON.parse(await readFile(storePath(), "utf8")));
    memoryStores.set(storePath(), parsed);
    return parsed;
  } catch {
    return emptyStore();
  }
}

export async function readStore(): Promise<StoreFile> {
  return readStoreFile();
}

async function writeStoreFile(store: StoreFile): Promise<void> {
  const key = storePath();
  memoryStores.set(key, store);
  try {
    await mkdir(dataDir(), { recursive: true });
    const tmp = `${key}.${process.pid}.${Date.now()}.tmp`;
    await writeFile(tmp, JSON.stringify(store, null, 2), "utf8");
    await rename(tmp, key);
  } catch {
    // Keep the in-memory copy; the request must not fail on a read-only disk.
  }
}
