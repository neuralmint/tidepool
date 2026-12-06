/**
 * Exitability math for constant-product (x*y=k) Solana pools.
 *
 * Selling `v` USD of a token into a pool whose quote reserve is Q moves the
 * price by `v / (Q + v)`. A balanced pool holds roughly half its USD value in
 * the quote asset, so Q ≈ liquidity / 2:
 *
 *   slippage(size)      = size / (liquidity/2 + size)
 *   depthAt(slippage)   = d * liquidity / (2 * (1 - d))
 *
 * These are estimates, not quotes: real routes split across pools and use
 * concentrated liquidity. The UI states the model next to every number.
 */
import { clamp } from "@/lib/format";

export type ExitVerdict = "clean" | "workable" | "thin" | "trap" | "unknown";

export interface ExitMetrics {
  /** Largest sell that stays within 1% / 5% / 10% price impact, in USD. */
  depth1PctUsd: number | null;
  depth5PctUsd: number | null;
  depth10PctUsd: number | null;
  /** Estimated price impact of a $10,000 sell, in percent. */
  slipFor10kPct: number | null;
  /** depth10 / 24h volume. Low values mean the volume is a treadmill. */
  volumeCoverage: number | null;
  verdict: ExitVerdict;
  /** True when volume dwarfs the liquidity that could absorb it. */
  mirage: boolean;
}

export const EMPTY_EXIT: ExitMetrics = {
  depth1PctUsd: null,
  depth5PctUsd: null,
  depth10PctUsd: null,
  slipFor10kPct: null,
  volumeCoverage: null,
  verdict: "unknown",
  mirage: false,
};

export function depthAtSlippage(liquidityUsd: number | null, slippage: number): number | null {
  if (liquidityUsd === null || !Number.isFinite(liquidityUsd) || liquidityUsd <= 0) return null;
  if (slippage <= 0 || slippage >= 1) return null;
  return (slippage * liquidityUsd) / (2 * (1 - slippage));
}

export function slippageForSize(liquidityUsd: number | null, sizeUsd: number): number | null {
  if (liquidityUsd === null || !Number.isFinite(liquidityUsd) || liquidityUsd <= 0) return null;
  if (sizeUsd <= 0) return 0;
  return (sizeUsd / (liquidityUsd / 2 + sizeUsd)) * 100;
}

export function exitVerdict(slipFor10kPct: number | null): ExitVerdict {
  if (slipFor10kPct === null) return "unknown";
  if (slipFor10kPct >= 25) return "trap";
  if (slipFor10kPct >= 10) return "thin";
  if (slipFor10kPct >= 3) return "workable";
  return "clean";
}

export function exitMetrics(liquidityUsd: number | null, volume24hUsd: number | null): ExitMetrics {
  if (liquidityUsd === null || !Number.isFinite(liquidityUsd) || liquidityUsd <= 0) return EMPTY_EXIT;
  const depth10 = depthAtSlippage(liquidityUsd, 0.1);
  const slip = slippageForSize(liquidityUsd, 10_000);
  const coverage = depth10 !== null && volume24hUsd !== null && volume24hUsd > 0 ? depth10 / volume24hUsd : null;
  return {
    depth1PctUsd: depthAtSlippage(liquidityUsd, 0.01),
    depth5PctUsd: depthAtSlippage(liquidityUsd, 0.05),
    depth10PctUsd: depth10,
    slipFor10kPct: slip,
    volumeCoverage: coverage,
    verdict: exitVerdict(slip),
    mirage: coverage !== null && coverage < 0.05 && volume24hUsd !== null && volume24hUsd >= 50_000,
  };
}

export function medianOf(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

export interface ExitAggregate {
  medianSlipFor10kPct: number;
  /** Share of tokens where a $10k exit costs more than 10%. */
  pctTokensOver10PctSlip: number;
  totalVolume24hUsd: number;
  totalExitDepth10Usd: number;
  /** How many dollars of 10%-impact exit depth exist per dollar of volume. */
  exitCoverage: number;
  sampleSize: number;
}

export function aggregateExit(
  tokens: Array<{ liquidityUsd: number | null; volume24hUsd: number | null; exit: ExitMetrics }>,
): ExitAggregate {
  const slips = tokens.map((token) => token.exit.slipFor10kPct).filter((value): value is number => value !== null);
  const totalVolume = tokens.reduce((sum, token) => sum + (token.volume24hUsd ?? 0), 0);
  const totalDepth = tokens.reduce((sum, token) => sum + (token.exit.depth10PctUsd ?? 0), 0);
  return {
    medianSlipFor10kPct: Math.round(medianOf(slips) * 10) / 10,
    pctTokensOver10PctSlip: slips.length === 0 ? 0 : Math.round((slips.filter((slip) => slip > 10).length / slips.length) * 100),
    totalVolume24hUsd: totalVolume,
    totalExitDepth10Usd: totalDepth,
    exitCoverage: totalVolume > 0 ? totalDepth / totalVolume : 0,
    sampleSize: tokens.length,
  };
}

/** Human label for the verdict, used by the UI and the share card. */
export const VERDICT_LABEL: Record<ExitVerdict, string> = {
  clean: "Clean exit",
  workable: "Workable",
  thin: "Thin",
  trap: "Exit trap",
  unknown: "Unmeasured",
};

export const VERDICT_COPY: Record<ExitVerdict, string> = {
  clean: "Depth absorbs retail-size exits without drama.",
  workable: "Normal small-cap friction — don't exit all at once.",
  thin: "Size down or split the order; the book is shallow.",
  trap: "Treat the quote as decoration. There is no exit at size.",
  unknown: "No usable pool depth was found.",
};

export function formatImpact(pct: number | null): string {
  if (pct === null) return "—";
  if (pct >= 100) return ">100%";
  return `${pct.toFixed(1)}%`;
}

export function clampImpact(pct: number): number {
  return clamp(pct, 0, 100);
}
