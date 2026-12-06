/**
 * Discovery pipeline: pool universe -> one candidate per long-tail token ->
 * CoinGecko market context -> risk flags -> Exit Score.
 *
 * Pure transformations live here so they are unit-testable without network
 * access; `loadDiscovery()` is the thin orchestration layer.
 */
import { num } from "@/lib/format";
import { assessRisk, riskLevelOf, type IndexerRisk } from "@/lib/risk";
import { scoreToken } from "@/lib/scoring";
import { aggregateExit, exitMetrics } from "@/lib/exit";
import type {
  ChangeSet,
  CoinGeckoContext,
  DiscoveryResult,
  HolderReport,
  OnchainInfo,
  PoolRef,
  TokenRef,
  TokenSummary,
  TxnSet,
} from "@/lib/types";
import type { CoinGeckoMarket } from "@/lib/providers/coingecko";
import { longTailSide, MAJOR_MINTS, fetchPoolUniverse } from "@/lib/providers/geckoterminal";
import { fetchMarketsByIds } from "@/lib/providers/coingecko";
import { coinGeckoPoint } from "@/lib/analysis";
import { listSources } from "@/lib/sources";
import { medianOf } from "@/lib/exit";

export interface DiscoverConfig {
  minLiquidityUsd: number;
  maxMcapUsd: number;
  minAgeHours: number;
  limit: number;
}

export function discoverConfig(): DiscoverConfig {
  return {
    minLiquidityUsd: num(process.env.TIDEPOOL_MIN_LIQUIDITY) ?? 15_000,
    maxMcapUsd: num(process.env.TIDEPOOL_MAX_MCAP) ?? 150_000_000,
    minAgeHours: 0.25,
    limit: 80,
  };
}

export interface Candidate {
  token: TokenRef;
  priceUsd: number | null;
  pools: PoolRef[];
  bestPool: PoolRef;
  /** Exit depth: the deepest pool where the token is the base asset. */
  liquidityUsd: number | null;
  /** Sum of indexed pool reserves, used only for spread/context. */
  totalLiquidityUsd: number | null;
  volume24hUsd: number | null;
  mcapUsd: number | null;
  fdvUsd: number | null;
  change: ChangeSet;
  txns: TxnSet;
  ageHours: number | null;
}

const STABLE_SYMBOLS: Record<string, true> = {
  USDC: true,
  USDT: true,
  PYUSD: true,
  UXD: true,
  USDH: true,
  USDS: true,
  FDUSD: true,
  DAI: true,
};

const EMPTY_CHANGE: ChangeSet = { m5: null, m15: null, h1: null, h6: null, h24: null };
const EMPTY_TXNS: TxnSet = { buys: 0, sells: 0, buyers: 0, sellers: 0 };

function poolLiquidity(pool: PoolRef): number {
  return pool.liquidityUsd ?? 0;
}

/** Collapse a pool snapshot into one candidate per token, keeping the deepest pool. */
export function groupCandidates(pools: PoolRef[]): Candidate[] {
  const uniquePools = new Map<string, PoolRef>();
  for (const pool of pools) uniquePools.set(pool.address, pool);

  interface Accum {
    token: TokenRef;
    pools: PoolRef[];
    sidePrice: Map<string, number | null>;
  }
  const byToken = new Map<string, Accum>();

  for (const pool of uniquePools.values()) {
    const side = longTailSide(pool);
    if (!side) continue;
    if (MAJOR_MINTS[side.token.address] === true || STABLE_SYMBOLS[side.token.symbol.toUpperCase()]) continue;
    const entry: Accum = byToken.get(side.token.address) ?? { token: side.token, pools: [], sidePrice: new Map() };
    entry.pools.push(pool);
    entry.sidePrice.set(pool.address, side.priceUsd);
    byToken.set(side.token.address, entry);
  }

  const now = Date.now();
  const candidates: Candidate[] = [];

  for (const entry of byToken.values()) {
    const baseSide = entry.pools.filter((pool) => pool.base.address === entry.token.address);
    const ranked = baseSide.length > 0 ? baseSide : entry.pools;
    const bestPool = ranked.reduce((best, pool) => (poolLiquidity(pool) > poolLiquidity(best) ? pool : best));
    const tokenIsBase = bestPool.base.address === entry.token.address;
    const oldest = entry.pools
      .map((pool) => (pool.createdAt ? Date.parse(pool.createdAt) : NaN))
      .filter((ts) => Number.isFinite(ts))
      .sort((a, b) => a - b)[0];

    candidates.push({
      token: entry.token,
      priceUsd: entry.sidePrice.get(bestPool.address) ?? null,
      pools: entry.pools,
      bestPool,
      liquidityUsd: bestPool.liquidityUsd,
      totalLiquidityUsd: entry.pools.reduce((sum, pool) => sum + (pool.liquidityUsd ?? 0), 0) || null,
      volume24hUsd: entry.pools.reduce((sum, pool) => sum + (pool.volume24hUsd ?? 0), 0) || null,
      // Pool-level caps describe the base token; for SOL/TOKEN pools that is
      // SOL, not the long-tail asset, so leave them unknown.
      mcapUsd: tokenIsBase ? bestPool.mcapUsd : null,
      fdvUsd: tokenIsBase ? bestPool.fdvUsd : null,
      change: tokenIsBase ? bestPool.change : EMPTY_CHANGE,
      txns: tokenIsBase ? bestPool.txns : EMPTY_TXNS,
      ageHours: oldest ? (now - oldest) / 3_600_000 : null,
    });
  }
  return candidates;
}

export function isLongTail(candidate: Candidate, config: DiscoverConfig): boolean {
  if (candidate.liquidityUsd === null || candidate.liquidityUsd < config.minLiquidityUsd) return false;
  if (candidate.ageHours !== null && candidate.ageHours < config.minAgeHours) return false;
  const cap = candidate.mcapUsd ?? candidate.fdvUsd;
  if (cap !== null && cap > config.maxMcapUsd) return false;
  return true;
}

export function coinGeckoContext(
  candidate: Pick<Candidate, "token" | "priceUsd">,
  market: CoinGeckoMarket | undefined,
): CoinGeckoContext | null {
  const point = coinGeckoPoint(market);
  if (!point) return null;
  const dexPremiumPct =
    point.priceUsd && point.priceUsd > 0 && candidate.priceUsd !== null
      ? ((candidate.priceUsd - point.priceUsd) / point.priceUsd) * 100
      : null;
  return {
    id: market?.id ?? "",
    marketCapRank: point.rank,
    marketCap: point.marketCap,
    priceUsd: point.priceUsd,
    totalVolume: point.volume,
    athChangePct: point.athChangePct,
    athDate: point.athDate,
    dexPremiumPct,
    lastUpdated: point.lastUpdated,
  };
}

export interface SummaryInput {
  token: TokenRef;
  bestPool: PoolRef;
  pools: PoolRef[];
  priceUsd: number | null;
  liquidityUsd: number | null;
  totalLiquidityUsd?: number | null;
  volume24hUsd: number | null;
  mcapUsd: number | null;
  fdvUsd: number | null;
  change: ChangeSet;
  txns: TxnSet;
  ageHours: number | null;
  holders?: HolderReport | null;
  onchain?: OnchainInfo | null;
  lpLockedPct?: number | null;
  indexerRisks?: IndexerRisk[];
  market?: CoinGeckoMarket;
  origin: TokenSummary["origin"];
  fetchedAt: string;
  /** True only when every pool for the token is in `pools`. */
  poolsKnown: boolean;
}

export function buildSummary(input: SummaryInput): TokenSummary {
  const holders = input.holders ?? null;
  const flags = assessRisk({
    symbol: input.token.symbol,
    name: input.token.name,
    liquidityUsd: input.liquidityUsd,
    volume24hUsd: input.volume24hUsd,
    mcapUsd: input.mcapUsd,
    fdvUsd: input.fdvUsd,
    poolAgeHours: input.ageHours,
    poolCount: input.poolsKnown ? input.pools.length : 0,
    topPoolLiquidityUsd: input.poolsKnown ? input.bestPool.liquidityUsd : null,
    onchain: input.onchain ?? null,
    holders,
    lpLockedPct: input.lpLockedPct ?? null,
    indexerRisks: input.indexerRisks ?? [],
  });

  const score = scoreToken({
    liquidityUsd: input.liquidityUsd,
    volume24hUsd: input.volume24hUsd,
    txns: input.txns,
    poolCount: input.pools.length,
    topPoolLiquidityUsd: input.bestPool.liquidityUsd,
    totalLiquidityUsd: input.totalLiquidityUsd ?? null,
    poolSpreadKnown: input.poolsKnown,
    top10Pct: holders?.top10Pct ?? null,
    flags,
  });

  return {
    address: input.token.address,
    name: input.token.name,
    symbol: input.token.symbol,
    imageUrl: input.token.imageUrl,
    coingeckoId: input.token.coingeckoId ?? input.market?.id ?? null,
    priceUsd: input.priceUsd,
    liquidityUsd: input.liquidityUsd,
    volume24hUsd: input.volume24hUsd,
    mcapUsd: input.mcapUsd ?? input.market?.market_cap ?? null,
    fdvUsd: input.fdvUsd,
    change: input.change,
    txns: input.txns,
    poolCount: input.pools.length,
    topPool: input.bestPool,
    poolAgeHours: input.ageHours,
    score,
    exit: exitMetrics(input.liquidityUsd, input.volume24hUsd),
    riskLevel: riskLevelOf(flags),
    flags,
    holderScan: holders,
    coingecko: coinGeckoContext({ token: input.token, priceUsd: input.priceUsd }, input.market),
    origin: input.origin,
    fetchedAt: input.fetchedAt,
  };
}

export interface DiscoveryBuildInput {
  pools: PoolRef[];
  markets: Map<string, CoinGeckoMarket>;
  config: DiscoverConfig;
  origin: TokenSummary["origin"];
  fetchedAt: string;
  warnings: string[];
}

export function buildDiscovery(input: DiscoveryBuildInput): DiscoveryResult {
  const candidates = groupCandidates(input.pools).filter((candidate) => isLongTail(candidate, input.config));
  const summaries = candidates.map((candidate) =>
    buildSummary({
      token: candidate.token,
      bestPool: candidate.bestPool,
      pools: candidate.pools,
      priceUsd: candidate.priceUsd,
      liquidityUsd: candidate.liquidityUsd,
      totalLiquidityUsd: candidate.totalLiquidityUsd,
      volume24hUsd: candidate.volume24hUsd,
      mcapUsd: candidate.mcapUsd,
      fdvUsd: candidate.fdvUsd,
      change: candidate.change,
      txns: candidate.txns,
      ageHours: candidate.ageHours,
      market: candidate.token.coingeckoId ? input.markets.get(candidate.token.coingeckoId) : undefined,
      origin: input.origin,
      fetchedAt: input.fetchedAt,
      poolsKnown: false,
    }),
  );
  summaries.sort((a, b) => b.score.total - a.score.total || (b.liquidityUsd ?? 0) - (a.liquidityUsd ?? 0));

  const returned = summaries.slice(0, input.config.limit);
  const agg = aggregateExit(returned);

  return {
    mode: "live",
    origin: input.origin,
    dataFetchedAt: input.fetchedAt,
    generatedAt: new Date().toISOString(),
    tokens: returned,
    stats: {
      poolsScanned: input.pools.length,
      tokensFound: candidates.length,
      tokensReturned: returned.length,
      flagged: returned.filter((token) => token.riskLevel !== "low").length,
      medianLiquidityUsd: Math.round(medianOf(returned.map((token) => token.liquidityUsd ?? 0))),
      medianSlipFor10kPct: agg.medianSlipFor10kPct,
      pctTokensOver10PctSlip: agg.pctTokensOver10PctSlip,
      totalVolume24hUsd: agg.totalVolume24hUsd,
      totalExitDepth10Usd: agg.totalExitDepth10Usd,
      exitCoverage: agg.exitCoverage,
    },
    sources: listSources(),
    warnings: input.warnings,
  };
}

export async function loadDiscovery(): Promise<DiscoveryResult> {
  const config = discoverConfig();
  const universe = await fetchPoolUniverse();
  const candidates = groupCandidates(universe.pools).filter((candidate) => isLongTail(candidate, config));
  const ids = candidates
    .map((candidate) => candidate.token.coingeckoId)
    .filter((id): id is string => typeof id === "string" && id.length > 0);

  const warnings = [...universe.warnings];
  const markets = new Map<string, CoinGeckoMarket>();
  if (ids.length > 0) {
    try {
      const result = await fetchMarketsByIds(ids);
      for (const market of result.items) markets.set(market.id, market);
    } catch (err) {
      warnings.push(`CoinGecko market context unavailable: ${err instanceof Error ? err.message : "unknown error"}`);
    }
  }

  return buildDiscovery({ pools: universe.pools, markets, config, origin: universe.origin, fetchedAt: universe.fetchedAt, warnings });
}

/** Volume that cannot exit — the editorial ranking behind the Mirage Board. */
export function mirageScore(token: TokenSummary): number {
  if (!token.exit.mirage) return 0;
  const coverage = token.exit.volumeCoverage;
  if (coverage === null) return 0;
  return (token.volume24hUsd ?? 0) * Math.min(1, Math.max(0, 1 - coverage));
}
