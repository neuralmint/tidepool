import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { cached, clearMemoryCache } from "@/lib/cache";

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "tidepool-cache-"));
  process.env.TIDEPOOL_DATA_DIR = dir;
  clearMemoryCache();
});

afterEach(async () => {
  delete process.env.TIDEPOOL_DATA_DIR;
  clearMemoryCache();
  vi.useRealTimers();
  await rm(dir, { recursive: true, force: true });
});

describe("cache", () => {
  it("serves a fresh hit without calling the loader again", async () => {
    const loader = vi.fn(async () => "value");
    const first = await cached("k", { ttlMs: 60_000 }, loader);
    const second = await cached("k", { ttlMs: 60_000 }, loader);
    expect(first).toMatchObject({ value: "value", stale: false });
    expect(second.value).toBe("value");
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it("coalesces concurrent misses into one load", async () => {
    const deferred = Promise.withResolvers<string>();
    const loader = vi.fn(() => deferred.promise);
    const a = cached("inflight", { ttlMs: 60_000 }, loader);
    const b = cached("inflight", { ttlMs: 60_000 }, loader);
    deferred.resolve("loaded");
    const [first, second] = await Promise.all([a, b]);
    expect(loader).toHaveBeenCalledTimes(1);
    expect(first.value).toBe("loaded");
    expect(second.value).toBe("loaded");
  });

  it("falls back to a stale value when the loader fails", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-06T10:00:00Z"));
    await cached("stale", { ttlMs: 1_000, staleMs: 60_000 }, async () => 42);
    vi.setSystemTime(new Date("2026-12-06T10:00:05Z"));
    const hit = await cached("stale", { ttlMs: 1_000, staleMs: 60_000 }, async () => {
      throw new Error("upstream 429");
    });
    expect(hit).toMatchObject({ value: 42, stale: true });
  });

  it("propagates the loader error once the stale window has passed", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-06T10:00:00Z"));
    await cached("expired", { ttlMs: 1_000, staleMs: 2_000 }, async () => ({ ok: true }));
    vi.setSystemTime(new Date("2026-12-06T10:01:00Z"));
    await expect(
      cached("expired", { ttlMs: 1_000, staleMs: 2_000 }, async () => {
        throw new Error("upstream down");
      }),
    ).rejects.toThrow("upstream down");
  });

  it("revalidates after the TTL", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-06T10:00:00Z"));
    let value = 1;
    await cached("ttl", { ttlMs: 1_000 }, async () => value);
    value = 2;
    vi.setSystemTime(new Date("2026-12-06T10:00:02Z"));
    const hit = await cached("ttl", { ttlMs: 1_000 }, async () => value);
    expect(hit.value).toBe(2);
  });
});
