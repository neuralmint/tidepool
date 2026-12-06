/**
 * The Exit Score: 0-100 on how realistically a position can be exited.
 *
 * Deliberately not a generic momentum screener. Factors answer one question —
 * "if I buy this, can I get out?" — using pool depth, the ratio of 24h volume to
 * exit-able depth, holder distribution, pool redundancy and trade flow. Missing
 * data lowers coverage instead of being scored as zero.
 */
import { clamp } from "@/lib/format";
import type { RiskFlag, Score, ScoreFactor, TxnSet } from "@/lib/types";
import { depthAtSlippage, slippageForSize } from "@/lib/exit";

export interface ScoreInput {
  liquidityUsd: number | null;
  volume24hUsd: number | null;
  txns: TxnSet;
  poolCount: number;
  topPoolLiquidityUsd: number | null;
  totalLiquidityUsd?: number | null;
  /** Discovery only sees a pool sample, so the spread factor stays unscored there. */
  poolSpreadKnown?: boolean;
  top10Pct?: number | null;
  flags?: RiskFlag[];
}

interface FactorSpec {
  key: string;
  label: string;
  weight: number;
  ratio: number | null;
  detail: string;
}

const WEIGHTS = {
  exitDepth: 32,
  volumeCoverage: 24,
  distribution: 18,
  poolSpread: 14,
  flow: 12,
} as const;

function exitDepthFactor(liquidity: number | null): FactorSpec {
  const depth = depthAtSlippage(liquidity, 0.1);
  const ratio = depth === null ? null : clamp(Math.log10(Math.max(depth, 1) / 500) / Math.log10(400), 0, 1);
  return {
    key: "exitDepth",
    label: "Exit depth",
    weight: WEIGHTS.exitDepth,
    ratio,
    detail:
      depth === null
        ? "No pool depth measured"
        : `$${Math.round(depth).toLocaleString("en-US")} can exit before -10% price impact`,
  };
}

function coverageFactor(liquidity: number | null, volume: number | null): FactorSpec {
  const depth = depthAtSlippage(liquidity, 0.1);
  const coverage = depth !== null && volume !== null && volume > 0 ? depth / volume : null;
  const ratio = coverage === null ? null : clamp(Math.log10(Math.max(coverage, 1e-5) / 0.005) / Math.log10(200), 0, 1);
  return {
    key: "volumeCoverage",
    label: "Volume backed by depth",
    weight: WEIGHTS.volumeCoverage,
    ratio,
    detail:
      coverage === null
        ? "No 24h volume to compare"
        : `${(coverage * 100).toFixed(coverage < 0.1 ? 1 : 0)}¢ of exit depth per $1 traded`,
  };
}

function distributionFactor(top10Pct: number | null | undefined): FactorSpec {
  const ratio = top10Pct === null || top10Pct === undefined ? null : clamp((60 - top10Pct) / 45, 0, 1);
  return {
    key: "distribution",
    label: "Holder distribution",
    weight: WEIGHTS.distribution,
    ratio,
    detail:
      top10Pct === null || top10Pct === undefined
        ? "Run the holder scan on the token page"
        : `Top 10 accounts hold ${top10Pct.toFixed(1)}%`,
  };
}

function inputTotal(liquidityUsd: number | null, totalLiquidityUsd: number | null | undefined): number | null {
  const candidate = totalLiquidityUsd ?? liquidityUsd;
  return candidate !== null && candidate > 0 ? candidate : null;
}

function poolSpreadFactor(
  poolCount: number,
  topPoolLiquidityUsd: number | null,
  liquidityUsd: number | null,
  totalLiquidityUsd: number | null | undefined,
  known: boolean,
): FactorSpec {
  if (!known) {
    return {
      key: "poolSpread",
      label: "Liquidity spread",
      weight: WEIGHTS.poolSpread,
      ratio: null,
      detail: "Full pool map runs on the token page",
    };
  }
  const denominator = inputTotal(liquidityUsd, totalLiquidityUsd);
  const share = topPoolLiquidityUsd !== null && denominator !== null ? topPoolLiquidityUsd / denominator : null;
  const ratio = share === null ? clamp((poolCount - 1) / 3, 0, 1) : clamp(1 - share, 0, 1);
  return {
    key: "poolSpread",
    label: "Liquidity spread",
    weight: WEIGHTS.poolSpread,
    ratio,
    detail:
      share === null
        ? "Pool concentration unknown"
        : poolCount <= 1
          ? "All depth in a single pool"
          : `Top pool holds ${(share * 100).toFixed(0)}% of depth across ${poolCount} pools`,
  };
}

function flowFactor(txns: TxnSet): FactorSpec {
  const total = txns.buys + txns.sells;
  const ratio = total === 0 ? null : clamp((txns.buys / total - 0.4) / 0.25, 0, 1);
  return {
    key: "flow",
    label: "Exit pressure",
    weight: WEIGHTS.flow,
    ratio,
    detail: total === 0 ? "No trades in 24h" : `${Math.round((txns.buys / total) * 100)}% buys (${txns.buys}/${total})`,
  };
}

const PENALTY = { critical: 15, warn: 6, info: 1.5 } as const;

export function riskPenalty(flags: RiskFlag[]): number {
  const raw = flags.reduce((sum, flag) => sum + PENALTY[flag.severity], 0);
  return Math.min(45, Math.round(raw * 10) / 10);
}

export function scoreToken(input: ScoreInput): Score {
  const specs: FactorSpec[] = [
    exitDepthFactor(input.liquidityUsd),
    coverageFactor(input.liquidityUsd, input.volume24hUsd),
    distributionFactor(input.top10Pct),
    poolSpreadFactor(input.poolCount, input.topPoolLiquidityUsd, input.liquidityUsd, input.totalLiquidityUsd, input.poolSpreadKnown === true),
    flowFactor(input.txns),
  ];

  const factors: ScoreFactor[] = specs.map((spec) => ({
    key: spec.key,
    label: spec.label,
    weight: spec.weight,
    ratio: spec.ratio ?? 0,
    points: spec.ratio === null ? 0 : Math.round(spec.ratio * spec.weight * 10) / 10,
    detail: spec.detail,
  }));

  const availableWeight = specs.reduce((sum, spec) => sum + (spec.ratio === null ? 0 : spec.weight), 0);
  const earned = factors.reduce((sum, factor) => sum + factor.points, 0);
  const quality = availableWeight === 0 ? 0 : (earned / availableWeight) * 100;
  const penalty = riskPenalty(input.flags ?? []);
  const total = Math.round(clamp(quality - penalty, 0, 100));

  return {
    total,
    factors,
    coverage: Math.round((availableWeight / 100) * 100) / 100,
    penalty,
  };
}

export function scoreBand(total: number): { label: string; tone: "hot" | "warm" | "cool" | "cold" } {
  if (total >= 75) return { label: "Deep", tone: "hot" };
  if (total >= 60) return { label: "Sound", tone: "warm" };
  if (total >= 45) return { label: "Watch", tone: "cool" };
  return { label: "Fragile", tone: "cold" };
}

/** Display helper for the detail page's slippage simulator. */
export function simulateSlippage(liquidityUsd: number | null, sizeUsd: number): number | null {
  return slippageForSize(liquidityUsd, sizeUsd);
}
