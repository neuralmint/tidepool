/**
 * Token page assembly: CoinGecko DEX pools + CoinGecko market reference +
 * Solana mint state + holder distribution + 48h OHLCV, joined into one
 * explainable exitability report. Every enrichment is best-effort and labelled.
 */
import type { IndexerRisk } from "@/lib/risk";
import { buildSummary } from "@/lib/discovery";
import type { CoinGeckoMarket } from "@/lib/providers/coingecko";
import { fetchMarketsByIds } from "@/lib/providers/coingecko";
import { fetchOhlcv, fetchTokenInfo, fetchTokenPools } from "@/lib/providers/geckoterminal";
import { fetchRugcheck } from "@/lib/providers/rugcheck";
import { fetchLargestAccounts, fetchMintState } from "@/lib/providers/solana";
import { listSources } from "@/lib/sources";
import type { Candle, HolderReport, OnchainInfo, PoolRef, SourceStatus, TokenDetail } from "@/lib/types";

export interface DetailBundle {
  detail: TokenDetail;
  sources: SourceStatus[];
  warnings: string[];
}

function bestPool(pools: PoolRef[], tokenAddress: string): PoolRef {
  // Prefer pools where the token is the base asset: a quote-side pool's USD
  // reserve is mostly the other asset and would overstate exit depth.
  const baseSide = pools.filter((pool) => pool.base.address === tokenAddress);
  const quoteSide = pools.filter((pool) => pool.quote.address === tokenAddress);
  const usable = baseSide.length > 0 ? baseSide : quoteSide.length > 0 ? quoteSide : pools;
  return usable.reduce((best, pool) => ((pool.liquidityUsd ?? 0) > (best.liquidityUsd ?? 0) ? pool : best));
}

export async function loadTokenDetail(address: string): Promise<DetailBundle> {
  const info = await fetchTokenInfo(address);

  const warnings: string[] = [];
  let pools: PoolRef[] = [];
  let poolsComplete = false;
  let poolsError: string | null = null;
  try {
    const result = await fetchTokenPools(address);
    pools = result.pools;
    poolsComplete = result.complete;
    if (!result.complete) {
      warnings.push(`Pool map truncated at ${result.pages * 20} pools; depth totals are partial.`);
    }
  } catch (err) {
    poolsError = err instanceof Error ? err.message : "unknown error";
    warnings.push(`Pool map unavailable: ${poolsError}`);
  }
  if (pools.length === 0) {
    throw new Error(
      poolsError
        ? `Pool map temporarily unavailable (${poolsError}). Retry in a moment.`
        : `No DEX pools indexed for ${info.symbol} yet.`,
    );
  }

  const deepest = bestPool(pools, address);
  const tokenSidePools = pools.filter((pool) => pool.base.address === address);
  const spreadPools = tokenSidePools.length > 0 ? tokenSidePools : pools.filter((pool) => pool.quote.address === address);
  const chartPool = spreadPools.reduce((best, pool) => ((pool.liquidityUsd ?? 0) > (best.liquidityUsd ?? 0) ? pool : best), deepest);
  const totalLiquidityUsd = spreadPools.reduce((sum, pool) => sum + (pool.liquidityUsd ?? 0), 0) || deepest.liquidityUsd;

  const [rugResult, mintResult, candleResult, marketResult] = await Promise.allSettled([
    fetchRugcheck(address),
    fetchMintState(address),
    fetchOhlcv(chartPool.address),
    info.coingeckoId ? fetchMarketsByIds([info.coingeckoId]) : Promise.resolve(null),
  ]);

  const rug = rugResult.status === "fulfilled" ? rugResult.value : null;
  if (rugResult.status === "rejected") warnings.push(`Indexer report unavailable: ${String(rugResult.reason)}`);

  const mint = mintResult.status === "fulfilled" ? mintResult.value.info : null;
  if (mintResult.status === "rejected") warnings.push("Solana RPC mint state unavailable; falling back to indexer data.");

  const candles: Candle[] = candleResult.status === "fulfilled" ? candleResult.value.candles : [];
  if (candleResult.status === "rejected") warnings.push("OHLCV history unavailable.");

  let market: CoinGeckoMarket | undefined;
  if (marketResult.status === "fulfilled" && marketResult.value) {
    market = marketResult.value.items.find((item) => item.id === info.coingeckoId);
  } else if (marketResult.status === "rejected") {
    warnings.push("CoinGecko market reference unavailable.");
  }

  let holders: HolderReport | null = rug?.holders ?? null;
  if (!holders) {
    holders = await fetchLargestAccounts(address, mint?.supply ?? rug?.supply ?? null);
    if (holders) warnings.push("Holder distribution read from raw Solana token accounts (indexer unavailable).");
  }

  const onchain: OnchainInfo | null = mint ?? (rug
    ? {
        mintAuthority: rug.mintAuthority,
        freezeAuthority: rug.freezeAuthority,
        supply: rug.supply,
        decimals: rug.decimals,
        tokenProgram: null,
        slot: null,
      }
    : null);

  const indexerRisks: IndexerRisk[] = rug?.risks ?? [];
  const origin = info.origin;

  const summary = buildSummary({
    token: {
      address,
      name: info.name,
      symbol: info.symbol,
      imageUrl: info.imageUrl,
      coingeckoId: info.coingeckoId,
    },
    bestPool: deepest,
    pools: spreadPools,
    priceUsd: info.priceUsd,
    liquidityUsd: deepest.liquidityUsd ?? info.liquidityUsd,
    totalLiquidityUsd,
    volume24hUsd: info.volume24hUsd,
    mcapUsd: info.mcapUsd,
    fdvUsd: info.fdvUsd,
    change: info.change.h24 === null ? deepest.change : info.change,
    txns: deepest.txns,
    ageHours: deepest.createdAt ? (Date.now() - Date.parse(deepest.createdAt)) / 3_600_000 : null,
    holders,
    onchain,
    lpLockedPct: rug?.lpLockedPct ?? null,
    indexerRisks,
    market,
    origin,
    fetchedAt: info.fetchedAt,
    poolsKnown: poolsComplete,
  });

  const detail: TokenDetail = {
    ...summary,
    pools: [...pools].sort((a, b) => (b.liquidityUsd ?? 0) - (a.liquidityUsd ?? 0)),
    holders,
    onchain,
    description: info.description,
    websites: info.websites,
    ohlcv: candles,
    lpLockedPct: rug?.lpLockedPct ?? null,
    totalHolders: holders?.totalHolders ?? rug?.totalHolders ?? null,
  };

  return { detail, sources: listSources(), warnings };
}
