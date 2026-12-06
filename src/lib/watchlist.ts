/** Watchlist baseline helpers — shared by the add and reset actions. */
import type { WatchBaseline } from "@/lib/types";

export interface MarketPoint {
  priceUsd: number | null;
  liquidityUsd: number | null;
  volume24hUsd: number | null;
}

/**
 * Baselines must be captured from the same endpoint the alert scan reads
 * (`tokens/multi`), otherwise a summed discovery figure can look like a 40%
 * liquidity drain on the next scan. Only overwrite available fields.
 */
export function alignBaseline(baseline: WatchBaseline, point: MarketPoint | null | undefined): WatchBaseline {
  if (!point) return baseline;
  return {
    ...baseline,
    priceUsd: point.priceUsd ?? baseline.priceUsd,
    liquidityUsd: point.liquidityUsd ?? baseline.liquidityUsd,
    volume24hUsd: point.volume24hUsd ?? baseline.volume24hUsd,
    capturedAt: new Date().toISOString(),
  };
}
