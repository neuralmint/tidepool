/** Cross-source joins: CoinGecko reference market data vs onchain DEX price. */
import { num } from "@/lib/format";
import type { CoinGeckoMarket } from "@/lib/providers/coingecko";

export interface CoinGeckoPricePoint {
  priceUsd: number | null;
  marketCap: number | null;
  rank: number | null;
  volume: number | null;
  athChangePct: number | null;
  athDate: string | null;
  lastUpdated: string | null;
}

export function coinGeckoPoint(market: CoinGeckoMarket | undefined): CoinGeckoPricePoint | null {
  if (!market) return null;
  return {
    priceUsd: num(market.current_price),
    marketCap: num(market.market_cap),
    rank: num(market.market_cap_rank),
    volume: num(market.total_volume),
    athChangePct: num(market.ath_change_percentage),
    athDate: market.ath_date ?? null,
    lastUpdated: market.last_updated ?? null,
  };
}

/** Percent difference between the DEX print and CoinGecko's reference price. */
export function dexPremiumPct(dexPrice: number | null, referencePrice: number | null): number | null {
  if (dexPrice === null || referencePrice === null || referencePrice <= 0) return null;
  return ((dexPrice - referencePrice) / referencePrice) * 100;
}
