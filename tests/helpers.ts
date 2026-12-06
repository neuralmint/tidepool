import type { ChangeSet, PoolRef, TokenRef } from "@/lib/types";

export const SOL: TokenRef = {
  address: "So11111111111111111111111111111111111111112",
  name: "Wrapped SOL",
  symbol: "SOL",
  imageUrl: null,
  coingeckoId: "wrapped-solana",
};

export const USDC: TokenRef = {
  address: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  name: "USD Coin",
  symbol: "USDC",
  imageUrl: null,
  coingeckoId: "usd-coin",
};

const FLAT: ChangeSet = { m5: 0, m15: null, h1: 1, h6: 2, h24: 5 };

export function token(address: string, symbol = "TEST"): TokenRef {
  return { address, name: `${symbol} token`, symbol, imageUrl: null, coingeckoId: null };
}

export function pool(overrides: Partial<PoolRef> & { base?: TokenRef; quote?: TokenRef } = {}): PoolRef {
  const base = overrides.base ?? token("TokenA111111111111111111111111111111111111111", "AAA");
  const quote = overrides.quote ?? SOL;
  return {
    address: overrides.address ?? "Pool1111111111111111111111111111111111111111",
    name: overrides.name ?? `${base.symbol} / ${quote.symbol}`,
    dexId: overrides.dexId ?? "raydium",
    dexName: overrides.dexName ?? "Raydium",
    base,
    quote,
    priceUsd: overrides.priceUsd ?? 0.01,
    quotePriceUsd: overrides.quotePriceUsd ?? 180,
    liquidityUsd: overrides.liquidityUsd ?? 100_000,
    volume24hUsd: overrides.volume24hUsd ?? 50_000,
    mcapUsd: overrides.mcapUsd ?? 2_000_000,
    fdvUsd: overrides.fdvUsd ?? 2_500_000,
    createdAt: overrides.createdAt ?? new Date(Date.now() - 48 * 3_600_000).toISOString(),
    change: overrides.change ?? FLAT,
    txns: overrides.txns ?? { buys: 60, sells: 40, buyers: 30, sellers: 20 },
  };
}
