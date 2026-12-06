import { describe, expect, it } from "vitest";
import {
  aggregateExit,
  depthAtSlippage,
  exitMetrics,
  exitVerdict,
  medianOf,
  slippageForSize,
} from "@/lib/exit";

describe("exit math", () => {
  it("prices a $10k sell against pool depth", () => {
    // 1M liquidity -> 500k quote reserve; 10k / 510k = 1.9608%
    expect(slippageForSize(1_000_000, 10_000)).toBeCloseTo(1.9608, 3);
    expect(slippageForSize(16_000, 10_000)).toBeCloseTo(55.5556, 3);
    expect(slippageForSize(null, 10_000)).toBeNull();
    expect(slippageForSize(0, 10_000)).toBeNull();
  });

  it("inverts impact into an exit size", () => {
    expect(depthAtSlippage(1_000_000, 0.1)).toBeCloseTo(55_555.56, 1);
    expect(depthAtSlippage(1_000_000, 0.05)).toBeCloseTo(26_315.79, 1);
    expect(depthAtSlippage(1_000_000, 0.01)).toBeCloseTo(5_050.51, 1);
    // A $10k sell at exactly 1% impact requires ~$990k of depth.
    expect(depthAtSlippage(1_000_000, 0.1)! * 9).toBeCloseTo(500_000, 0);
    expect(depthAtSlippage(null, 0.1)).toBeNull();
    expect(depthAtSlippage(1_000_000, 1)).toBeNull();
  });

  it("classifies verdicts at the documented boundaries", () => {
    expect(exitVerdict(null)).toBe("unknown");
    expect(exitVerdict(2.9)).toBe("clean");
    expect(exitVerdict(3)).toBe("workable");
    expect(exitVerdict(9.99)).toBe("workable");
    expect(exitVerdict(10)).toBe("thin");
    expect(exitVerdict(25)).toBe("trap");
  });

  it("computes depth, coverage and mirage together", () => {
    const deep = exitMetrics(2_000_000, 1_000_000);
    expect(deep.verdict).toBe("clean");
    expect(deep.depth10PctUsd).toBeCloseTo(111_111.11, 1);
    expect(deep.volumeCoverage).toBeCloseTo(0.1111, 3);
    expect(deep.mirage).toBe(false);

    const mirage = exitMetrics(21_000, 2_900_000);
    expect(mirage.verdict).toBe("trap");
    expect(mirage.mirage).toBe(true);
    expect(mirage.volumeCoverage).toBeCloseTo(0.000402, 5);

    expect(exitMetrics(null, 500_000).verdict).toBe("unknown");
  });

  it("does not call a tiny-but-quiet pool a mirage", () => {
    const quiet = exitMetrics(80_000, 30_000);
    expect(quiet.mirage).toBe(false);
  });

  it("aggregates median impact and tape coverage", () => {
    const tokens = [
      { liquidityUsd: 1_000_000, volume24hUsd: 500_000, exit: exitMetrics(1_000_000, 500_000) },
      { liquidityUsd: 50_000, volume24hUsd: 900_000, exit: exitMetrics(50_000, 900_000) },
      { liquidityUsd: 20_000, volume24hUsd: 100_000, exit: exitMetrics(20_000, 100_000) },
    ];
    const result = aggregateExit(tokens);
    expect(result.sampleSize).toBe(3);
    expect(result.medianSlipFor10kPct).toBe(28.6);
    expect(result.pctTokensOver10PctSlip).toBe(67);
    expect(result.totalVolume24hUsd).toBe(1_500_000);
    expect(result.exitCoverage).toBeCloseTo(result.totalExitDepth10Usd / 1_500_000, 6);
  });

  it("handles empty samples and medians", () => {
    expect(aggregateExit([])).toMatchObject({ medianSlipFor10kPct: 0, pctTokensOver10PctSlip: 0, exitCoverage: 0 });
    expect(medianOf([])).toBe(0);
    expect(medianOf([5])).toBe(5);
    expect(medianOf([1, 2, 3, 4])).toBe(2.5);
  });
});
