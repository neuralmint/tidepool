import { describe, expect, it } from "vitest";
import { buildDiscovery, buildSummary, discoverConfig, groupCandidates, isLongTail, mirageScore } from "@/lib/discovery";
import { exitMetrics } from "@/lib/exit";
import { pool, SOL, token, USDC } from "./helpers";
import type { CoinGeckoMarket } from "@/lib/providers/coingecko";

const AAA = token("TokenA111111111111111111111111111111111111111", "AAA");

describe("discovery grouping", () => {
  it("collapses multiple pools into one token, keeping the deepest pool", () => {
    const shallow = pool({ address: "PoolShallow", base: AAA, liquidityUsd: 40_000, priceUsd: 0.008, volume24hUsd: 10_000 });
    const deep = pool({ address: "PoolDeep", base: AAA, liquidityUsd: 160_000, priceUsd: 0.011, volume24hUsd: 90_000 });
    const candidates = groupCandidates([shallow, deep]);
    expect(candidates).toHaveLength(1);
    const candidate = candidates[0];
    expect(candidate.bestPool.address).toBe("PoolDeep");
    expect(candidate.priceUsd).toBe(0.011);
    expect(candidate.liquidityUsd).toBe(160_000);
    expect(candidate.totalLiquidityUsd).toBe(200_000);
    expect(candidate.volume24hUsd).toBe(100_000);
    expect(candidate.pools).toHaveLength(2);
  });

  it("deduplicates identical pool addresses from different feeds", () => {
    const one = pool({ address: "SamePool", base: AAA, liquidityUsd: 10_000 });
    const duplicate = pool({ address: "SamePool", base: AAA, liquidityUsd: 10_000 });
    expect(groupCandidates([one, duplicate])).toHaveLength(1);
  });

  it("skips major/major pools and stablecoin bases", () => {
    const majorPair = pool({ base: SOL, quote: USDC });
    expect(groupCandidates([majorPair])).toHaveLength(0);
    const stable = pool({ base: token("UsdcMint111111111111111111111111111111111111", "USDC") });
    expect(groupCandidates([stable])).toHaveLength(0);
  });

  it("tracks the long-tail side when a major is the base", () => {
    const inverted = pool({
      base: SOL,
      quote: token("QuoteToken11111111111111111111111111111111111", "QQQ"),
      priceUsd: 180,
      quotePriceUsd: 0.0025,
      liquidityUsd: 55_000,
    });
    const candidate = groupCandidates([inverted])[0];
    expect(candidate.token.symbol).toBe("QQQ");
    expect(candidate.priceUsd).toBe(0.0025);
    expect(candidate.change.h24).toBeNull();
    expect(candidate.txns.buys).toBe(0);
  });

  it("applies the long-tail depth, age and cap filters", () => {
    const config = discoverConfig();
    const base = groupCandidates([pool({ base: AAA, liquidityUsd: 50_000, mcapUsd: 5_000_000, fdvUsd: 5_000_000 })])[0];
    expect(isLongTail(base, { ...config, minLiquidityUsd: 15_000 })).toBe(true);
    expect(isLongTail(base, { ...config, minLiquidityUsd: 100_000 })).toBe(false);
    expect(isLongTail({ ...base, mcapUsd: 400_000_000 }, config)).toBe(false);
    expect(isLongTail({ ...base, ageHours: 0.1 }, config)).toBe(false);
    expect(isLongTail({ ...base, mcapUsd: null, fdvUsd: 400_000_000 }, config)).toBe(false);
  });

  it("scores a summary and exposes the exit verdict", () => {
    const candidate = groupCandidates([pool({ base: AAA, liquidityUsd: 20_000, volume24hUsd: 1_200_000 })])[0];
    const summary = buildSummary({
      token: AAA,
      bestPool: candidate.bestPool,
      pools: candidate.pools,
      priceUsd: candidate.priceUsd,
      liquidityUsd: candidate.liquidityUsd,
      volume24hUsd: candidate.volume24hUsd,
      mcapUsd: candidate.mcapUsd,
      fdvUsd: candidate.fdvUsd,
      change: candidate.change,
      txns: candidate.txns,
      ageHours: candidate.ageHours,
      origin: "live",
      fetchedAt: new Date().toISOString(),
      poolsKnown: true,
    });
    expect(summary.exit.verdict).toBe("trap");
    expect(summary.exit.slipFor10kPct).toBeGreaterThan(25);
    expect(summary.flags.some((flag) => flag.id === "volume-mirage")).toBe(true);
    expect(summary.riskLevel).not.toBe("low");
    expect(summary.score.total).toBeLessThan(50);
  });

  it("joins CoinGecko context and computes the DEX premium", () => {
    const candidate = groupCandidates([pool({ base: AAA, priceUsd: 1.02, liquidityUsd: 500_000 })])[0];
    const market: CoinGeckoMarket = {
      id: "aaa",
      symbol: "aaa",
      name: "AAA",
      current_price: 1,
      market_cap: 5_000_000,
      market_cap_rank: 900,
      total_volume: 700_000,
      ath_change_percentage: -40,
      ath_date: "2025-01-01T00:00:00Z",
      last_updated: "2026-12-06T00:00:00Z",
    };
    const summary = buildSummary({
      token: AAA,
      bestPool: candidate.bestPool,
      pools: candidate.pools,
      priceUsd: 1.02,
      liquidityUsd: 500_000,
      volume24hUsd: 50_000,
      mcapUsd: 5_000_000,
      fdvUsd: 5_000_000,
      change: candidate.change,
      txns: candidate.txns,
      ageHours: 100,
      market,
      origin: "live",
      fetchedAt: new Date().toISOString(),
      poolsKnown: true,
    });
    expect(summary.coingecko?.marketCapRank).toBe(900);
    expect(summary.coingecko?.dexPremiumPct).toBeCloseTo(2, 6);
  });

  it("rankings prioritise unexitable volume", () => {
    const unexitable = {
      volume24hUsd: 2_000_000,
      exit: exitMetrics(20_000, 2_000_000),
    } as Parameters<typeof mirageScore>[0];
    const healthy = {
      volume24hUsd: 2_000_000,
      exit: exitMetrics(2_000_000, 2_000_000),
    } as Parameters<typeof mirageScore>[0];
    expect(mirageScore(unexitable)).toBeGreaterThan(mirageScore(healthy));
    expect(mirageScore(healthy)).toBe(0);
  });

  it("builds a discovery payload with sample size and exit stats", () => {
    const result = buildDiscovery({
      pools: [
        pool({ address: "P1", base: AAA, liquidityUsd: 300_000, volume24hUsd: 90_000 }),
        pool({ address: "P2", base: token("TokenB111111111111111111111111111111111111111", "BBB"), liquidityUsd: 25_000, volume24hUsd: 400_000 }),
      ],
      markets: new Map(),
      config: { ...discoverConfig(), minLiquidityUsd: 15_000, maxMcapUsd: 150_000_000 },
      origin: "live",
      fetchedAt: new Date().toISOString(),
      warnings: [],
    });
    expect(result.tokens).toHaveLength(2);
    expect(result.stats.poolsScanned).toBe(2);
    expect(result.stats.tokensReturned).toBe(2);
    expect(result.stats.pctTokensOver10PctSlip).toBe(50);
    expect(result.stats.exitCoverage).toBeGreaterThan(0);
    expect(result.tokens[0].score.total).toBeGreaterThanOrEqual(result.tokens[1].score.total);
  });
});
