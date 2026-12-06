import { describe, expect, it } from "vitest";
import { assessRisk, countBySeverity, pct, riskLevelOf } from "@/lib/risk";
import type { HolderReport } from "@/lib/types";

const BASE = {
  symbol: "TEST",
  name: "Test Token",
  liquidityUsd: 500_000,
  volume24hUsd: 300_000,
  mcapUsd: 10_000_000,
  fdvUsd: 12_000_000,
  poolAgeHours: 24 * 30,
  poolCount: 3,
  topPoolLiquidityUsd: 200_000,
};

function holders(top1: number, top10: number): HolderReport {
  return {
    source: "rugcheck",
    label: "test",
    top: [],
    top1Pct: top1,
    top10Pct: top10,
    top20Pct: top10,
    totalHolders: 1000,
    asOf: new Date().toISOString(),
  };
}

describe("risk engine", () => {
  it("finds nothing in a clean, deep, renounced token", () => {
    const flags = assessRisk({
      ...BASE,
      onchain: { mintAuthority: null, freezeAuthority: null, supply: 1, decimals: 9, tokenProgram: "spl-token", slot: 1 },
      holders: holders(5, 20),
      lpLockedPct: 95,
    });
    expect(flags).toEqual([]);
    expect(riskLevelOf(flags)).toBe("low");
  });

  it("flags live mint and freeze authority with onchain provenance", () => {
    const flags = assessRisk({
      ...BASE,
      onchain: { mintAuthority: "abc", freezeAuthority: "def", supply: 1, decimals: 9, tokenProgram: "spl-token", slot: 1 },
    });
    expect(flags.find((flag) => flag.id === "mint-authority")).toMatchObject({ severity: "critical", source: "onchain" });
    expect(flags.find((flag) => flag.id === "freeze-authority")).toMatchObject({ severity: "warn" });
    expect(riskLevelOf(flags)).toBe("critical");
  });

  it("escalates exit liquidity and mirage volume", () => {
    const flags = assessRisk({ ...BASE, liquidityUsd: 16_000, volume24hUsd: 2_000_000 });
    expect(flags.some((flag) => flag.id === "liquidity-thin")).toBe(true);
    expect(flags.find((flag) => flag.id === "volume-mirage")?.severity).toBe("critical");

    const criticalDepth = assessRisk({ ...BASE, liquidityUsd: 3_000, volume24hUsd: 100_000 });
    expect(criticalDepth.find((flag) => flag.id === "liquidity-critical")?.severity).toBe("critical");
  });

  it("flags concentration at the documented thresholds", () => {
    const severe = assessRisk({ ...BASE, holders: holders(31, 66) });
    expect(severe.find((flag) => flag.id === "holder-top1-critical")).toBeDefined();
    expect(severe.find((flag) => flag.id === "holder-top10-critical")).toBeDefined();
    expect(riskLevelOf(severe)).toBe("critical");

    const mild = assessRisk({ ...BASE, holders: holders(16, 41) });
    expect(mild.filter((flag) => flag.severity === "warn")).toHaveLength(2);
    expect(riskLevelOf(mild)).toBe("high");
  });

  it("only treats an unlocked LP as a flag on young, small pools", () => {
    expect(assessRisk({ ...BASE, liquidityUsd: 80_000, poolAgeHours: 48, lpLockedPct: 10 }).some((flag) => flag.id === "lp-unlocked")).toBe(true);
    expect(assessRisk({ ...BASE, liquidityUsd: 2_000_000, poolAgeHours: 48, lpLockedPct: 10 }).some((flag) => flag.id === "lp-unlocked")).toBe(false);
    expect(assessRisk({ ...BASE, liquidityUsd: 80_000, poolAgeHours: 1200, lpLockedPct: 10 }).some((flag) => flag.id === "lp-unlocked")).toBe(false);
  });

  it("flags a single pool only when it is the whole market", () => {
    const single = assessRisk({ ...BASE, poolCount: 1, topPoolLiquidityUsd: 100_000 });
    expect(single.find((flag) => flag.id === "single-pool")?.severity).toBe("warn");
    const sampled = assessRisk({ ...BASE, poolCount: 0, topPoolLiquidityUsd: null });
    expect(sampled.find((flag) => flag.id === "single-pool")).toBeUndefined();
  });

  it("catches ticker impersonation and unusual symbols", () => {
    expect(assessRisk({ ...BASE, symbol: "SOL", name: "Not Wrapped" }).some((flag) => flag.id === "symbol-major")).toBe(true);
    expect(assessRisk({ ...BASE, symbol: "ЅОL", name: "Cyrillic" }).some((flag) => flag.id === "symbol-spoof")).toBe(true);
    expect(assessRisk({ ...BASE, symbol: "WSOL", name: "Wrapped SOL" }).some((flag) => flag.id === "symbol-major")).toBe(false);
  });

  it("merges indexer risks and maps severity", () => {
    const flags = assessRisk({
      ...BASE,
      indexerRisks: [
        { name: "Mutable metadata", description: "Owner can change metadata", level: "warn" },
        { name: "Honeypot", description: "Transfers blocked", level: "danger" },
      ],
    });
    expect(flags.find((flag) => flag.id === "indexer-honeypot")?.severity).toBe("critical");
    expect(flags.every((flag) => flag.source === "indexer")).toBe(true);
    expect(countBySeverity(flags)).toMatchObject({ critical: 1, warn: 1 });
  });

  it("parses loose percentages conservatively", () => {
    expect(pct("42.5")).toBe(42.5);
    expect(pct(140)).toBeNull();
    expect(pct(null)).toBeNull();
  });
});

describe("indexer risk dedupe", () => {
  it("keeps independent indexer evidence when the local rule did not fire", () => {
    const flags = assessRisk({
      ...BASE,
      liquidityUsd: 900_000,
      indexerRisks: [{ name: "Low liquidity", description: "Indexer considers depth thin", level: "warn" }],
    });
    expect(flags.some((flag) => flag.id === "liquidity-thin")).toBe(false);
    expect(flags.some((flag) => flag.id === "indexer-low-liquidity")).toBe(true);
  });

  it("drops an indexer duplicate only after the local rule fires", () => {
    const flags = assessRisk({
      ...BASE,
      liquidityUsd: 16_000,
      indexerRisks: [
        { name: "Low liquidity", description: "duplicate of local depth rule", level: "warn" },
        { name: "LP not locked", description: "LP can be withdrawn", level: "warn" },
      ],
      poolAgeHours: 48,
      lpLockedPct: 10,
    });
    expect(flags.some((flag) => flag.id === "liquidity-thin")).toBe(true);
    expect(flags.some((flag) => flag.id === "indexer-low-liquidity")).toBe(false);
    expect(flags.some((flag) => flag.id === "lp-unlocked")).toBe(true);
    expect(flags.some((flag) => flag.id === "indexer-lp-not-locked")).toBe(false);
  });
});
