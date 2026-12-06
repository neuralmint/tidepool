/**
 * One scan source for watchlists, so the baseline, alert values and export all
 * come from the same pool the exit report uses (the deepest token-side pool).
 */
import { dataMode } from "@/lib/providers";
import { fetchPoolSnapshot, fetchTokensMulti, type MultiTokenPoint } from "@/lib/providers/geckoterminal";
import { mockDiscovery } from "@/lib/providers/mock";
import type { WatchItem } from "@/lib/types";

async function pointFromPool(item: WatchItem): Promise<MultiTokenPoint | null> {
  if (!item.poolAddress) return null;
  const pool = await fetchPoolSnapshot(item.poolAddress);
  const isBase = pool.baseAddress === item.address;
  const priceUsd = isBase ? pool.basePriceUsd : pool.quotePriceUsd;
  return {
    address: item.address,
    name: item.name,
    symbol: item.symbol,
    imageUrl: item.imageUrl,
    priceUsd,
    liquidityUsd: pool.liquidityUsd,
    volume24hUsd: pool.volume24hUsd,
    mcapUsd: null,
    fdvUsd: null,
  };
}

export async function snapshotWatchlist(items: WatchItem[]): Promise<{ points: Map<string, MultiTokenPoint>; skipped: string[] }> {
  const points = new Map<string, MultiTokenPoint>();
  const skipped: string[] = [];
  if (items.length === 0) return { points, skipped };

  if (dataMode() === "mock") {
    const fixtures = new Map(mockDiscovery().tokens.map((token) => [token.address, token]));
    for (const item of items) {
      const token = fixtures.get(item.address);
      if (!token) {
        skipped.push(`${item.symbol}: not in the mock fixture set`);
        continue;
      }
      points.set(item.address, {
        address: token.address,
        name: token.name,
        symbol: token.symbol,
        imageUrl: token.imageUrl,
        priceUsd: token.priceUsd,
        liquidityUsd: token.liquidityUsd,
        volume24hUsd: token.volume24hUsd,
        mcapUsd: token.mcapUsd,
        fdvUsd: token.fdvUsd,
      });
    }
    return { points, skipped };
  }

  const withPools = items.filter((item) => item.poolAddress);
  const withoutPools = items.filter((item) => !item.poolAddress);
  const settled = await Promise.allSettled(withPools.map((item) => pointFromPool(item)));

  settled.forEach((result, index) => {
    const item = withPools[index];
    if (result.status === "fulfilled" && result.value) points.set(item.address, result.value);
    else skipped.push(`${item.symbol}: pool snapshot unavailable`);
  });

  if (withoutPools.length > 0) {
    try {
      const fallback = await fetchTokensMulti(withoutPools.map((item) => item.address));
      for (const point of fallback.tokens) points.set(point.address, point);
    } catch {
      skipped.push("Token-level fallback snapshot unavailable for watch items without a pool address.");
    }
  }

  return { points, skipped };
}
