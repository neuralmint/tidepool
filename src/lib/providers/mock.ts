/**
 * Deterministic mock dataset for offline demos, tests and judge verification.
 *
 * Every number here is synthetic and every response is labelled `mock` so it can
 * never be mistaken for live market data. The shape matches the live pipeline
 * exactly, which lets tests exercise scoring, risk and reporting end to end.
 */
import { aggregateExit, exitMetrics } from "@/lib/exit";
import { buildSummary, discoverConfig, type Candidate } from "@/lib/discovery";
import { medianOf } from "@/lib/exit";
import type {
  Candle,
  ChangeSet,
  CoinGeckoContext,
  DiscoveryResult,
  HolderAccount,
  PoolRef,
  SourceStatus,
  TokenDetail,
  TokenRef,
} from "@/lib/types";

const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

function rng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function addressFrom(seed: string, prefix = "Mk"): string {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const random = rng(hash >>> 0);
  let out = prefix;
  while (out.length < 44) out += ALPHABET[Math.floor(random() * ALPHABET.length)];
  return out;
}

interface Fixture {
  symbol: string;
  name: string;
  liquidity: number;
  volume: number;
  mcap: number;
  fdv: number;
  buys: number;
  sells: number;
  ageHours: number;
  top1: number;
  top10: number;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  lpLocked: number | null;
  cgRank: number | null;
  cgPremium: number | null;
  indexerRisk?: { name: string; description: string; level: "info" | "warn" | "danger" };
}

const FIXTURES: Fixture[] = [
  {
    symbol: "DRIFT",
    name: "Driftwood",
    liquidity: 2_450_000,
    volume: 1_180_000,
    mcap: 41_000_000,
    fdv: 52_000_000,
    buys: 5_820,
    sells: 5_140,
    ageHours: 24 * 210,
    top1: 4.2,
    top10: 19.4,
    mintAuthority: null,
    freezeAuthority: null,
    lpLocked: 96,
    cgRank: 612,
    cgPremium: 0.4,
  },
  {
    symbol: "KELP",
    name: "Kelp Line",
    liquidity: 940_000,
    volume: 610_000,
    mcap: 18_500_000,
    fdv: 22_000_000,
    buys: 3_120,
    sells: 2_980,
    ageHours: 24 * 96,
    top1: 7.1,
    top10: 31.2,
    mintAuthority: null,
    freezeAuthority: null,
    lpLocked: 88,
    cgRank: 1_204,
    cgPremium: -1.2,
  },
  {
    symbol: "ANEM",
    name: "Anemone",
    liquidity: 310_000,
    volume: 1_900_000,
    mcap: 9_400_000,
    fdv: 14_800_000,
    buys: 9_400,
    sells: 8_100,
    ageHours: 24 * 22,
    top1: 11.8,
    top10: 44.6,
    mintAuthority: null,
    freezeAuthority: null,
    lpLocked: 61,
    cgRank: null,
    cgPremium: null,
    indexerRisk: { name: "Mutable metadata", description: "Token metadata can be changed by the owner.", level: "warn" },
  },
  {
    symbol: "BRINE",
    name: "Brine Protocol",
    liquidity: 168_000,
    volume: 88_000,
    mcap: 4_100_000,
    fdv: 6_900_000,
    buys: 1_180,
    sells: 1_020,
    ageHours: 24 * 61,
    top1: 9.4,
    top10: 38.1,
    mintAuthority: null,
    freezeAuthority: null,
    lpLocked: 72,
    cgRank: null,
    cgPremium: null,
  },
  {
    symbol: "SHELL",
    name: "Shellgame",
    liquidity: 64_000,
    volume: 740_000,
    mcap: 1_800_000,
    fdv: 2_400_000,
    buys: 4_800,
    sells: 5_200,
    ageHours: 24 * 9,
    top1: 18.6,
    top10: 55.2,
    mintAuthority: "9xQeWvG816bUx9EPfEZg8fB8h7bYc9j5o9Y3s6m8Z2f4",
    freezeAuthority: null,
    lpLocked: 34,
    cgRank: null,
    cgPremium: null,
  },
  {
    symbol: "URCH",
    name: "Urchin",
    liquidity: 38_000,
    volume: 210_000,
    mcap: 890_000,
    fdv: 1_100_000,
    buys: 1_640,
    sells: 1_910,
    ageHours: 24 * 4,
    top1: 26.4,
    top10: 68.9,
    mintAuthority: "7yQeWvG816bUx9EPfEZg8fB8h7bYc9j5o9Y3s6m8Z2f5",
    freezeAuthority: "7yQeWvG816bUx9EPfEZg8fB8h7bYc9j5o9Y3s6m8Z2f5",
    lpLocked: 12,
    cgRank: null,
    cgPremium: null,
    indexerRisk: { name: "Low liquidity", description: "Pool depth is below the indexer's warning threshold.", level: "danger" },
  },
  {
    symbol: "MIRA",
    name: "Mirage Index",
    liquidity: 21_000,
    volume: 2_900_000,
    mcap: 640_000,
    fdv: 640_000,
    buys: 12_400,
    sells: 12_100,
    ageHours: 24 * 2,
    top1: 31.2,
    top10: 79.4,
    mintAuthority: "4xQeWvG816bUx9EPfEZg8fB8h7bYc9j5o9Y3s6m8Z2f6",
    freezeAuthority: null,
    lpLocked: 0,
    cgRank: null,
    cgPremium: null,
  },
  {
    symbol: "TIDE",
    name: "Tidewater",
    liquidity: 52_000,
    volume: 61_000,
    mcap: 2_200_000,
    fdv: 2_200_000,
    buys: 880,
    sells: 760,
    ageHours: 24 * 14,
    top1: 14.8,
    top10: 49.2,
    mintAuthority: null,
    freezeAuthority: null,
    lpLocked: 54,
    cgRank: null,
    cgPremium: null,
  },
  {
    symbol: "FATH",
    name: "Fathom",
    liquidity: 12_400,
    volume: 18_000,
    mcap: 310_000,
    fdv: 480_000,
    buys: 210,
    sells: 260,
    ageHours: 24 * 1.2,
    top1: 38.4,
    top10: 88.1,
    mintAuthority: "2xQeWvG816bUx9EPfEZg8fB8h7bYc9j5o9Y3s6m8Z2f7",
    freezeAuthority: null,
    lpLocked: 0,
    cgRank: null,
    cgPremium: null,
  },
  {
    symbol: "CORL",
    name: "Coral DAO",
    liquidity: 420_000,
    volume: 2_300_000,
    mcap: 26_000_000,
    fdv: 61_000_000,
    buys: 7_200,
    sells: 7_050,
    ageHours: 24 * 330,
    top1: 8.1,
    top10: 27.6,
    mintAuthority: null,
    freezeAuthority: null,
    lpLocked: 91,
    cgRank: 1_890,
    cgPremium: 2.7,
    indexerRisk: { name: "Large unlock overhang", description: "FDV is more than double circulating market cap.", level: "info" },
  },
  {
    symbol: "SHOAL",
    name: "Shoal",
    liquidity: 88_000,
    volume: 240_000,
    mcap: 3_600_000,
    fdv: 4_200_000,
    buys: 1_920,
    sells: 1_780,
    ageHours: 24 * 37,
    top1: 6.9,
    top10: 33.4,
    mintAuthority: null,
    freezeAuthority: null,
    lpLocked: 80,
    cgRank: null,
    cgPremium: null,
  },
  {
    symbol: "ABYS",
    name: "Abyssal",
    liquidity: 7_800,
    volume: 152_000,
    mcap: 190_000,
    fdv: 240_000,
    buys: 2_600,
    sells: 2_850,
    ageHours: 24 * 0.6,
    top1: 47.2,
    top10: 93.4,
    mintAuthority: "5xQeWvG816bUx9EPfEZg8fB8h7bYc9j5o9Y3s6m8Z2f8",
    freezeAuthority: "5xQeWvG816bUx9EPfEZg8fB8h7bYc9j5o9Y3s6m8Z2f8",
    lpLocked: 0,
    cgRank: null,
    cgPremium: null,
  },
];

function changeFor(seed: string): ChangeSet {
  const random = rng(seed.length * 977 + seed.charCodeAt(0));
  const scale = 4 + random() * 30;
  return {
    m5: round((random() - 0.45) * scale * 0.2),
    m15: round((random() - 0.45) * scale * 0.35),
    h1: round((random() - 0.45) * scale * 0.6),
    h6: round((random() - 0.45) * scale),
    h24: round((random() - 0.45) * scale * 2.2),
  };
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function tokenRef(fixture: Fixture): TokenRef {
  return {
    address: addressFrom(`mint:${fixture.symbol}`),
    name: fixture.name,
    symbol: fixture.symbol,
    imageUrl: null,
    coingeckoId: null,
  };
}

const MOCK_SUPPLY = 250_000_000;

function fixturePrice(fixture: Fixture): number {
  return fixture.mcap / MOCK_SUPPLY;
}

function poolFor(fixture: Fixture, index: number): PoolRef {
  const token = tokenRef(fixture);
  const sol: TokenRef = {
    address: "So11111111111111111111111111111111111111112",
    name: "Wrapped SOL",
    symbol: "SOL",
    imageUrl: null,
    coingeckoId: "wrapped-solana",
  };
  const price = fixturePrice(fixture);
  return {
    address: addressFrom(`pool:${fixture.symbol}:${index}`, "Mp"),
    name: `${fixture.symbol} / SOL`,
    dexId: index === 0 ? "raydium" : "orca",
    dexName: index === 0 ? "Raydium" : "Orca",
    base: token,
    quote: sol,
    priceUsd: Number(price.toPrecision(6)),
    quotePriceUsd: 184.2,
    liquidityUsd: fixture.liquidity,
    volume24hUsd: fixture.volume,
    mcapUsd: fixture.mcap,
    fdvUsd: fixture.fdv,
    createdAt: new Date(Date.now() - fixture.ageHours * 3_600_000).toISOString(),
    change: changeFor(fixture.symbol),
    txns: { buys: fixture.buys, sells: fixture.sells, buyers: Math.round(fixture.buys * 0.4), sellers: Math.round(fixture.sells * 0.4) },
  };
}

function holdersFor(fixture: Fixture): TokenDetail["holders"] {
  // Shares are normalised so the fixture's stated top-1/top-10 concentration is
  // reproduced exactly, which keeps risk-rule tests meaningful.
  const shape = [1, 0.42, 0.3, 0.22, 0.17, 0.13, 0.1, 0.08, 0.06, 0.05];
  const restTotal = Math.max(0.1, fixture.top10 - fixture.top1);
  const shapeSum = shape.slice(1).reduce((sum, value) => sum + value, 0);
  const top: HolderAccount[] = shape.map((weight, index) => {
    const pct = index === 0 ? fixture.top1 : round((weight / shapeSum) * restTotal);
    return {
      address: addressFrom(`holder:${fixture.symbol}:${index}`, "Hk"),
      owner: addressFrom(`owner:${fixture.symbol}:${index}`, "Ok"),
      pct,
      uiAmount: round((pct / 100) * MOCK_SUPPLY),
      insider: false,
    };
  });
  const sum = (n: number) => round(top.slice(0, n).reduce((acc, holder) => acc + holder.pct, 0));
  return {
    source: "rugcheck",
    label: "Mock fixture · deterministic holders",
    top,
    top1Pct: sum(1),
    top10Pct: sum(10),
    top20Pct: sum(10),
    totalHolders: 800 + Math.floor(rng(fixture.symbol.charCodeAt(0) * 31)() * 40_000),
    asOf: new Date().toISOString(),
  };
}

function candlesFor(fixture: Fixture, hours = 48): Candle[] {
  const random = rng(fixture.symbol.length * 131 + fixture.symbol.charCodeAt(0));
  const price = fixturePrice(fixture);
  let cursor = price * (1 - (random() - 0.5) * 0.2);
  const out: Candle[] = [];
  const start = Date.now() - hours * 3_600_000;
  for (let i = 0; i < hours; i++) {
    const drift = (fixture.volume / Math.max(fixture.liquidity, 1) - 1) * 0.0004;
    const open = cursor;
    const close = Math.max(open * (1 + drift + (random() - 0.5) * 0.045), 1e-12);
    const high = Math.max(open, close) * (1 + random() * 0.02);
    const low = Math.min(open, close) * (1 - random() * 0.02);
    out.push({ t: start + i * 3_600_000, o: open, h: high, l: low, c: close, v: fixture.volume / 24 });
    cursor = close;
  }
  return out;
}

function marketsFor(fixture: Fixture): CoinGeckoContext | null {
  if (fixture.cgRank === null) return null;
  const dexPrice = fixturePrice(fixture);
  const reference = dexPrice / (1 + (fixture.cgPremium ?? 0) / 100);
  return {
    id: fixture.symbol.toLowerCase(),
    marketCapRank: fixture.cgRank,
    marketCap: fixture.mcap,
    priceUsd: Number(reference.toPrecision(6)),
    totalVolume: fixture.volume * 1.4,
    athChangePct: -60 - fixture.symbol.length * 3,
    athDate: new Date(Date.now() - 400 * 86_400_000).toISOString(),
    dexPremiumPct: fixture.cgPremium,
    lastUpdated: new Date().toISOString(),
  };
}

function summaryFor(fixture: Fixture): TokenDetail {
  const base = poolFor(fixture, 0);
  const extraPool = poolFor(fixture, 1);
  const pools = [base, { ...extraPool, liquidityUsd: (base.liquidityUsd ?? fixture.liquidity) * 0.18 }];
  const holders = holdersFor(fixture);
  const summary = buildSummary({
    token: tokenRef(fixture),
    bestPool: pools[0],
    pools,
    priceUsd: base.priceUsd,
    liquidityUsd: fixture.liquidity,
    totalLiquidityUsd: pools.reduce((sum, pool) => sum + (pool.liquidityUsd ?? 0), 0),
    volume24hUsd: fixture.volume,
    mcapUsd: fixture.mcap,
    fdvUsd: fixture.fdv,
    change: base.change,
    txns: base.txns,
    ageHours: fixture.ageHours,
    holders,
    onchain: {
      mintAuthority: fixture.mintAuthority,
      freezeAuthority: fixture.freezeAuthority,
      supply: MOCK_SUPPLY,
      decimals: 6,
      tokenProgram: "spl-token",
      slot: 478_200_000,
    },
    lpLockedPct: fixture.lpLocked,
    indexerRisks: fixture.indexerRisk ? [fixture.indexerRisk] : [],
    origin: "mock",
    fetchedAt: new Date().toISOString(),
    poolsKnown: true,
  });

  return {
    ...summary,
    coingecko: marketsFor(fixture),
    pools,
    holders,
    onchain: {
      mintAuthority: fixture.mintAuthority,
      freezeAuthority: fixture.freezeAuthority,
      supply: MOCK_SUPPLY,
      decimals: 6,
      tokenProgram: "spl-token",
      slot: 478_200_000,
    },
    description: `${fixture.name} is a synthetic fixture used by Tidepool's offline demo mode. No real token or pool exists at this address.`,
    websites: [],
    ohlcv: candlesFor(fixture),
    lpLockedPct: fixture.lpLocked,
    totalHolders: holders?.totalHolders ?? null,
  };
}

const MOCK_SOURCES: SourceStatus[] = [
  { name: "Fixture dataset", kind: "fixture", ok: true, origin: "mock", fetchedAt: null, note: "deterministic synthetic data — not market data" },
];

function summaries(): TokenDetail[] {
  return FIXTURES.map(summaryFor);
}

export function mockDiscovery(): DiscoveryResult {
  const tokens = summaries().sort((a, b) => b.score.total - a.score.total);
  const agg = aggregateExit(tokens);
  const config = discoverConfig();
  return {
    mode: "mock",
    origin: "mock",
    dataFetchedAt: new Date().toISOString(),
    generatedAt: new Date().toISOString(),
    tokens,
    stats: {
      poolsScanned: tokens.length * 2,
      tokensFound: tokens.length,
      tokensReturned: tokens.length,
      flagged: tokens.filter((token) => token.riskLevel !== "low").length,
      medianLiquidityUsd: Math.round(medianOf(tokens.map((token) => token.liquidityUsd ?? 0))),
      medianSlipFor10kPct: agg.medianSlipFor10kPct,
      pctTokensOver10PctSlip: agg.pctTokensOver10PctSlip,
      totalVolume24hUsd: agg.totalVolume24hUsd,
      totalExitDepth10Usd: agg.totalExitDepth10Usd,
      exitCoverage: agg.exitCoverage,
    },
    sources: MOCK_SOURCES,
    warnings: [
      `Mock mode: ${config.minLiquidityUsd.toLocaleString("en-US")} USD minimum liquidity filter active. All tokens and addresses are synthetic.`,
    ],
  };
}

export function mockDetail(address: string): TokenDetail | null {
  return summaries().find((token) => token.address === address) ?? null;
}

/** Exposed for tests: the fixture set doubles as a golden corpus. */
export function mockCandidates(): Candidate[] {
  return FIXTURES.map((fixture) => {
    const pools = [poolFor(fixture, 0), poolFor(fixture, 1)];
    return {
      token: tokenRef(fixture),
      priceUsd: pools[0].priceUsd,
      pools,
      bestPool: pools[0],
      liquidityUsd: fixture.liquidity,
      totalLiquidityUsd: pools.reduce((sum, pool) => sum + (pool.liquidityUsd ?? 0), 0),
      volume24hUsd: fixture.volume,
      mcapUsd: fixture.mcap,
      fdvUsd: fixture.fdv,
      change: pools[0].change,
      txns: pools[0].txns,
      ageHours: fixture.ageHours,
    };
  });
}
