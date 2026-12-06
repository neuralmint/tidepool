import { describe, expect, it } from "vitest";
import { riskPenalty, scoreBand, scoreToken } from "@/lib/scoring";
import type { RiskFlag, TxnSet } from "@/lib/types";

const NEUTRAL: TxnSet = { buys: 100, sells: 100, buyers: 60, sellers: 60 };

function flag(severity: RiskFlag["severity"]): RiskFlag {
  return { id: severity, severity, title: severity, detail: "", source: "pool" };
}

describe("Exit Score", () => {
  it("rewards deeper pools and better volume coverage", () => {
    const thin = scoreToken({
      liquidityUsd: 20_000,
      volume24hUsd: 2_000_000,
      txns: NEUTRAL,
      poolCount: 1,
      topPoolLiquidityUsd: 20_000,
      poolSpreadKnown: true,
      top10Pct: 80,
    });
    const deep = scoreToken({
      liquidityUsd: 2_000_000,
      volume24hUsd: 300_000,
      txns: { buys: 150, sells: 100, buyers: 90, sellers: 60 },
      poolCount: 4,
      topPoolLiquidityUsd: 800_000,
      poolSpreadKnown: true,
      top10Pct: 18,
    });
    expect(deep.total).toBeGreaterThan(thin.total);
    expect(thin.total).toBeGreaterThanOrEqual(0);
    expect(deep.total).toBeLessThanOrEqual(100);
    expect(deep.coverage).toBe(1);
    expect(thin.coverage).toBe(1);
  });

  it("keeps missing factors out of the denominator", () => {
    const withoutHolders = scoreToken({
      liquidityUsd: 200_000,
      volume24hUsd: 100_000,
      txns: NEUTRAL,
      poolCount: 2,
      topPoolLiquidityUsd: 120_000,
      poolSpreadKnown: true,
      top10Pct: null,
    });
    expect(withoutHolders.coverage).toBeCloseTo(0.82, 2);
    const factor = withoutHolders.factors.find((entry) => entry.key === "distribution");
    expect(factor?.ratio).toBe(0);
    expect(factor?.points).toBe(0);
    expect(withoutHolders.total).toBeGreaterThan(0);
  });

  it("leaves the pool-spread factor unscored when discovery only sees a sample", () => {
    const sampled = scoreToken({
      liquidityUsd: 200_000,
      volume24hUsd: 100_000,
      txns: NEUTRAL,
      poolCount: 1,
      topPoolLiquidityUsd: 200_000,
      poolSpreadKnown: false,
    });
    expect(sampled.coverage).toBeCloseTo(0.68, 2);
    expect(sampled.factors.find((entry) => entry.key === "poolSpread")?.ratio).toBe(0);
  });

  it("applies risk penalties and floors the score at zero", () => {
    const input = {
      liquidityUsd: 18_000,
      volume24hUsd: 40_000,
      txns: NEUTRAL,
      poolCount: 1,
      topPoolLiquidityUsd: 18_000,
      poolSpreadKnown: true,
      top10Pct: 90,
    } as const;
    const clean = scoreToken({ ...input });
    const penalised = scoreToken({ ...input, flags: [flag("critical"), flag("warn")] });
    expect(penalised.total).toBeLessThan(clean.total);
    expect(penalised.penalty).toBe(21);
    const crushed = scoreToken({ ...input, flags: Array.from({ length: 4 }, () => flag("critical")) });
    expect(crushed.total).toBe(0);
    expect(riskPenalty([])).toBe(0);
    expect(riskPenalty([flag("info")])).toBe(1.5);
  });

  it("labels score bands", () => {
    expect(scoreBand(80).label).toBe("Deep");
    expect(scoreBand(61).label).toBe("Sound");
    expect(scoreBand(45).label).toBe("Watch");
    expect(scoreBand(10).label).toBe("Fragile");
  });
});
