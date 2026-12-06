import { describe, expect, it } from "vitest";
import { evaluateWatchlist, normalizeRules } from "@/lib/alerts";
import { DEFAULT_RULES } from "@/lib/store";
import type { AlertEvent, WatchItem } from "@/lib/types";
import type { MultiTokenPoint } from "@/lib/providers/geckoterminal";

function item(address: string, baseline: Partial<WatchItem["baseline"]> = {}): WatchItem {
  return {
    address,
    symbol: "TEST",
    name: "Test",
    imageUrl: null,
    poolAddress: null,
    addedAt: new Date(Date.now() - 3_600_000).toISOString(),
    baseline: {
      priceUsd: 1,
      liquidityUsd: 100_000,
      volume24hUsd: 50_000,
      score: 60,
      riskLevel: "low",
      top10Pct: 30,
      capturedAt: new Date(Date.now() - 3_600_000).toISOString(),
      ...baseline,
    },
    lastCheckedAt: null,
    notes: null,
  };
}

function point(address: string, overrides: Partial<MultiTokenPoint> = {}): MultiTokenPoint {
  return {
    address,
    name: "Test",
    symbol: "TEST",
    imageUrl: null,
    priceUsd: 1,
    liquidityUsd: 100_000,
    volume24hUsd: 50_000,
    mcapUsd: 1_000_000,
    fdvUsd: 1_000_000,
    ...overrides,
  };
}

const ADDRESS = "TokenA111111111111111111111111111111111111111";

function evaluate(points: MultiTokenPoint[], history: AlertEvent[] = [], now = Date.now()) {
  return evaluateWatchlist({
    items: [item(ADDRESS)],
    points: new Map(points.map((entry) => [entry.address, entry])),
    rules: DEFAULT_RULES,
    history,
    now,
  });
}

describe("alert engine", () => {
  it("fires nothing when the snapshot matches the baseline", () => {
    const result = evaluate([point(ADDRESS)]);
    expect(result.triggered).toEqual([]);
  });

  it("fires a pump at the threshold and records magnitude", () => {
    const result = evaluate([point(ADDRESS, { priceUsd: 1.3 })]);
    expect(result.triggered).toHaveLength(1);
    expect(result.triggered[0]).toMatchObject({ kind: "price-pump", severity: "warn" });
    expect(result.triggered[0].value).toBeCloseTo(30, 5);
  });

  it("escalates a larger pump and fires a dump separately", () => {
    const pump = evaluate([point(ADDRESS, { priceUsd: 1.6 })]);
    expect(pump.triggered[0].severity).toBe("critical");
    const dump = evaluate([point(ADDRESS, { priceUsd: 0.6 })]);
    expect(dump.triggered[0].kind).toBe("price-dump");
    expect(dump.triggered[0].value).toBeCloseTo(-40, 5);
  });

  it("fires on liquidity loss and volume spikes", () => {
    const drained = evaluate([point(ADDRESS, { liquidityUsd: 60_000 })]);
    expect(drained.triggered.map((alert) => alert.kind)).toEqual(["liquidity-drop"]);
    const frenzy = evaluate([point(ADDRESS, { volume24hUsd: 200_000 })]);
    expect(frenzy.triggered.map((alert) => alert.kind)).toEqual(["volume-spike"]);
    expect(frenzy.triggered[0].value).toBeCloseTo(4, 5);
  });

  it("suppresses repeats inside the cooldown window", () => {
    const now = Date.parse("2026-12-06T12:00:00Z");
    const first = evaluate([point(ADDRESS, { priceUsd: 1.4 })], [], now);
    const alert = first.triggered[0];
    const second = evaluate([point(ADDRESS, { priceUsd: 1.5 })], [alert], now + 10 * 60_000);
    expect(second.triggered).toHaveLength(0);
    const afterCooldown = evaluate([point(ADDRESS, { priceUsd: 1.5 })], [alert], now + 61 * 60_000);
    expect(afterCooldown.triggered).toHaveLength(1);
  });

  it("skips tokens with no fresh market point", () => {
    const result = evaluate([]);
    expect(result.triggered).toEqual([]);
    expect(result.skipped[0]).toContain("no fresh market point");
  });

  it("clamps operator-supplied rule values", () => {
    const rules = normalizeRules({ pumpPct: -10, dumpPct: 5000, liquidityDropPct: 140, volumeSpikeX: 0, cooldownMinutes: -5 }, DEFAULT_RULES);
    expect(rules.pumpPct).toBe(1);
    expect(rules.dumpPct).toBe(1000);
    expect(rules.liquidityDropPct).toBe(100);
    expect(rules.volumeSpikeX).toBe(1.1);
    expect(rules.cooldownMinutes).toBe(0);
    expect(normalizeRules({}, DEFAULT_RULES)).toEqual(DEFAULT_RULES);
  });
});
