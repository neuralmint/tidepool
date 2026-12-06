/** Shared domain types for Tidepool. */
import type { ExitMetrics } from "@/lib/exit";

export type DataMode = "live" | "mock";
export type Origin = "live" | "cache" | "mock";

export type Severity = "critical" | "warn" | "info";
export type RiskLevel = "low" | "medium" | "high" | "critical";

export interface ChangeSet {
  m5: number | null;
  m15: number | null;
  h1: number | null;
  h6: number | null;
  h24: number | null;
}

export interface TxnSet {
  buys: number;
  sells: number;
  buyers: number;
  sellers: number;
}

export interface TokenRef {
  address: string;
  name: string;
  symbol: string;
  imageUrl: string | null;
  coingeckoId: string | null;
}

export interface PoolRef {
  address: string;
  name: string;
  dexId: string;
  dexName: string;
  base: TokenRef;
  quote: TokenRef;
  priceUsd: number | null;
  quotePriceUsd: number | null;
  liquidityUsd: number | null;
  volume24hUsd: number | null;
  mcapUsd: number | null;
  fdvUsd: number | null;
  createdAt: string | null;
  change: ChangeSet;
  txns: TxnSet;
}

export interface ScoreFactor {
  key: string;
  label: string;
  weight: number;
  /** Normalised 0..1 input for this factor. */
  ratio: number;
  /** Points contributed (ratio * weight). */
  points: number;
  detail: string;
}

export interface Score {
  total: number;
  factors: ScoreFactor[];
  /** Weight that had data available, 0..1. */
  coverage: number;
  /** Points removed by risk flags before the final clamp. */
  penalty: number;
}

export interface RiskFlag {
  id: string;
  severity: Severity;
  title: string;
  detail: string;
  source: "onchain" | "market" | "holders" | "pool" | "indexer";
}

export interface HolderAccount {
  address: string;
  owner: string | null;
  pct: number;
  uiAmount: number | null;
  insider: boolean;
}

export interface HolderReport {
  source: "solana-rpc" | "rugcheck";
  label: string;
  top: HolderAccount[];
  top1Pct: number;
  top10Pct: number;
  top20Pct: number;
  totalHolders: number | null;
  asOf: string;
}

export interface OnchainInfo {
  mintAuthority: string | null;
  freezeAuthority: string | null;
  supply: number | null;
  decimals: number | null;
  tokenProgram: string | null;
  slot: number | null;
}

export interface CoinGeckoContext {
  id: string;
  marketCapRank: number | null;
  marketCap: number | null;
  priceUsd: number | null;
  totalVolume: number | null;
  athChangePct: number | null;
  athDate: string | null;
  /** DEX price vs CoinGecko reference price, percent. */
  dexPremiumPct: number | null;
  lastUpdated: string | null;
}

export interface Candle {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export interface TokenSummary {
  address: string;
  name: string;
  symbol: string;
  imageUrl: string | null;
  coingeckoId: string | null;
  priceUsd: number | null;
  liquidityUsd: number | null;
  volume24hUsd: number | null;
  mcapUsd: number | null;
  fdvUsd: number | null;
  change: ChangeSet;
  txns: TxnSet;
  poolCount: number;
  topPool: PoolRef;
  poolAgeHours: number | null;
  score: Score;
  exit: ExitMetrics;
  riskLevel: RiskLevel;
  flags: RiskFlag[];
  holderScan: HolderReport | null;
  coingecko: CoinGeckoContext | null;
  origin: Origin;
  fetchedAt: string;
}

export interface TokenDetail extends TokenSummary {
  pools: PoolRef[];
  holders: HolderReport | null;
  onchain: OnchainInfo | null;
  description: string | null;
  websites: string[];
  ohlcv: Candle[];
  lpLockedPct: number | null;
  totalHolders: number | null;
}

export interface SourceStatus {
  name: string;
  kind: "coingecko" | "geckoterminal" | "solana" | "rugcheck" | "fixture";
  ok: boolean;
  origin: Origin;
  fetchedAt: string | null;
  note: string | null;
}

export interface DiscoveryResult {
  mode: DataMode;
  /** Origin of the underlying pool snapshot. */
  origin: Origin;
  /** When the upstream pool data was fetched (may predate generatedAt). */
  dataFetchedAt: string;
  generatedAt: string;
  tokens: TokenSummary[];
  stats: {
    poolsScanned: number;
    tokensFound: number;
    tokensReturned: number;
    flagged: number;
    medianLiquidityUsd: number;
    medianSlipFor10kPct: number;
    pctTokensOver10PctSlip: number;
    totalVolume24hUsd: number;
    totalExitDepth10Usd: number;
    exitCoverage: number;
  };
  sources: SourceStatus[];
  warnings: string[];
}

/* ----------------------------- watchlist ----------------------------- */

export interface WatchBaseline {
  priceUsd: number | null;
  liquidityUsd: number | null;
  volume24hUsd: number | null;
  score: number;
  riskLevel: RiskLevel;
  top10Pct: number | null;
  capturedAt: string;
}

export interface WatchItem {
  address: string;
  symbol: string;
  name: string;
  imageUrl: string | null;
  /** Deepest token-side pool, the same source the exit report uses. */
  poolAddress: string | null;
  addedAt: string;
  baseline: WatchBaseline;
  lastCheckedAt: string | null;
  notes: string | null;
}

export interface AlertRules {
  pumpPct: number;
  dumpPct: number;
  liquidityDropPct: number;
  volumeSpikeX: number;
  cooldownMinutes: number;
}

export type AlertKind = "price-pump" | "price-dump" | "liquidity-drop" | "volume-spike";

export interface AlertEvent {
  id: string;
  address: string;
  symbol: string;
  kind: AlertKind;
  severity: Severity;
  title: string;
  detail: string;
  value: number;
  createdAt: string;
}

export interface StoreFile {
  version: 1;
  watchlist: WatchItem[];
  rules: AlertRules;
  alerts: AlertEvent[];
}

export interface AlertEvaluation {
  checked: number;
  triggered: AlertEvent[];
  skipped: string[];
  evaluatedAt: string;
}
