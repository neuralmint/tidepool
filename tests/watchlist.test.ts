import { describe, expect, it, vi } from "vitest";
import { alignBaseline } from "@/lib/watchlist";
import type { WatchBaseline } from "@/lib/types";

const BASE: WatchBaseline = {
  priceUsd: 1,
  liquidityUsd: 100_000,
  volume24hUsd: 50_000,
  score: 60,
  riskLevel: "low",
  top10Pct: 30,
  capturedAt: "2026-12-06T10:00:00.000Z",
};

describe("watchlist baselines", () => {
  it("captures the scan source so alerts do not compare different metrics", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-06T12:00:00Z"));
    const aligned = alignBaseline(BASE, { priceUsd: 1.1, liquidityUsd: 90_000, volume24hUsd: 70_000 });
    expect(aligned).toMatchObject({ priceUsd: 1.1, liquidityUsd: 90_000, volume24hUsd: 70_000, score: 60 });
    expect(aligned.capturedAt).toBe("2026-12-06T12:00:00.000Z");
    vi.useRealTimers();
  });

  it("keeps known values when the point is partial or missing", () => {
    expect(alignBaseline(BASE, null)).toBe(BASE);
    const partial = alignBaseline(BASE, { priceUsd: null, liquidityUsd: 80_000, volume24hUsd: null });
    expect(partial.priceUsd).toBe(1);
    expect(partial.liquidityUsd).toBe(80_000);
    expect(partial.volume24hUsd).toBe(50_000);
  });
});

describe("watchlist snapshots", () => {
  it("uses the fixture snapshot in mock mode and keeps pool identity", async () => {
    const { snapshotWatchlist } = await import("@/lib/watch-scan");
    const { mockDiscovery } = await import("@/lib/providers/mock");
    process.env.TIDEPOOL_MODE = "mock";
    const token = mockDiscovery().tokens[0];
    const item = {
      address: token.address,
      symbol: token.symbol,
      name: token.name,
      imageUrl: null,
      poolAddress: token.topPool.address,
      addedAt: new Date().toISOString(),
      baseline: { ...BASE },
      lastCheckedAt: null,
      notes: null,
    };
    const { points, skipped } = await snapshotWatchlist([item]);
    expect(skipped).toEqual([]);
    expect(points.get(token.address)?.priceUsd).toBe(token.priceUsd);
    expect(points.get(token.address)?.liquidityUsd).toBe(token.liquidityUsd);
    delete process.env.TIDEPOOL_MODE;
  });
});
