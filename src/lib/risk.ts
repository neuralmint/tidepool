/**
 * Risk engine: deterministic rules over DEX pool state, Solana mint state and
 * holder distribution. Flags carry a severity and their data source so the UI
 * can show provenance instead of a black-box "risky" badge.
 */
import { num } from "@/lib/format";
import { depthAtSlippage } from "@/lib/exit";
import type { HolderReport, OnchainInfo, RiskFlag, RiskLevel, Severity } from "@/lib/types";
import { severityRank } from "@/lib/format";

export interface IndexerRisk {
  name: string;
  description: string;
  level: "info" | "warn" | "danger";
}

export interface RiskInput {
  symbol: string;
  name: string;
  liquidityUsd: number | null;
  volume24hUsd: number | null;
  mcapUsd: number | null;
  fdvUsd: number | null;
  poolAgeHours: number | null;
  poolCount: number;
  topPoolLiquidityUsd: number | null;
  onchain?: OnchainInfo | null;
  holders?: HolderReport | null;
  lpLockedPct?: number | null;
  indexerRisks?: IndexerRisk[];
}

const MAJOR_SYMBOLS: Record<string, true> = {
  SOL: true,
  WSOL: true,
  USDC: true,
  USDT: true,
  BTC: true,
  WBTC: true,
  ETH: true,
  WETH: true,
  JITOSOL: true,
  MSOL: true,
  BSOL: true,
};

export function assessRisk(input: RiskInput): RiskFlag[] {
  const flags: RiskFlag[] = [];
  const { liquidityUsd, volume24hUsd, onchain, holders } = input;

  if (onchain?.mintAuthority) {
    flags.push({
      id: "mint-authority",
      severity: "critical",
      title: "Mint authority is live",
      detail: "The deployer can mint new supply at any time and dilute holders.",
      source: "onchain",
    });
  }
  if (onchain?.freezeAuthority) {
    flags.push({
      id: "freeze-authority",
      severity: "warn",
      title: "Freeze authority is live",
      detail: "The deployer can freeze holder token accounts, blocking transfers.",
      source: "onchain",
    });
  }

  if (liquidityUsd !== null) {
    if (liquidityUsd < 5_000) {
      flags.push({
        id: "liquidity-critical",
        severity: "critical",
        title: "Exit liquidity is thin",
        detail: `Only $${Math.round(liquidityUsd).toLocaleString("en-US")} of pooled liquidity — a modest sell can crater the price.`,
        source: "pool",
      });
    } else if (liquidityUsd < 25_000) {
      flags.push({
        id: "liquidity-thin",
        severity: "warn",
        title: "Low liquidity",
        detail: `$${Math.round(liquidityUsd).toLocaleString("en-US")} pooled is below the $25k working threshold.`,
        source: "pool",
      });
    }
  }

  if (liquidityUsd && volume24hUsd && liquidityUsd > 0) {
    const exitDepth = depthAtSlippage(liquidityUsd, 0.1);
    const coverage = exitDepth !== null && exitDepth > 0 ? volume24hUsd / exitDepth : null;
    if (coverage !== null && coverage > 100) {
      flags.push({
        id: "volume-mirage",
        severity: "critical",
        title: "Volume is a mirage",
        detail: `24h volume is ${Math.round(coverage)}× the size that can exit before -10% impact. The tape is not tradeable size.`,
        source: "market",
      });
    } else if (coverage !== null && coverage > 20) {
      flags.push({
        id: "volume-mirage-warn",
        severity: "warn",
        title: "Volume outruns exit depth",
        detail: `24h volume is ${Math.round(coverage)}× the exit-able depth at 10% impact.`,
        source: "market",
      });
    }

    const turnover = volume24hUsd / liquidityUsd;
    if (turnover > 100) {
      flags.push({
        id: "volume-wash",
        severity: "critical",
        title: "Turnover looks manufactured",
        detail: `${turnover.toFixed(0)}× daily volume on the pool's liquidity is a wash-trading signature.`,
        source: "market",
      });
    } else if (turnover > 25) {
      flags.push({
        id: "volume-hot",
        severity: "warn",
        title: "Unusually high turnover",
        detail: `${turnover.toFixed(0)}× volume/liquidity — verify the trades before trusting the move.`,
        source: "market",
      });
    }
  }

  if (input.poolAgeHours !== null && input.poolAgeHours < 6) {
    flags.push({
      id: "pool-fresh",
      severity: "info",
      title: "Pool is under 6 hours old",
      detail: "Price discovery is still forming; earliest prints are unreliable.",
      source: "pool",
    });
  }

  if (input.poolCount === 1 && input.topPoolLiquidityUsd !== null && input.topPoolLiquidityUsd < 500_000) {
    flags.push({
      id: "single-pool",
      severity: "warn",
      title: "All liquidity sits in one pool",
      detail: "A single DEX pool means one withdrawal or exploit removes the market.",
      source: "pool",
    });
  }

  // LP locks matter on young, small pools; established deep markets often burn
  // LP instead of locking it, so flagging them would be noise.
  const lpLockRelevant =
    input.liquidityUsd !== null && input.liquidityUsd < 250_000 && (input.poolAgeHours === null || input.poolAgeHours < 720);
  if (lpLockRelevant && input.lpLockedPct !== null && input.lpLockedPct !== undefined && input.lpLockedPct < 50) {
    flags.push({
      id: "lp-unlocked",
      severity: "warn",
      title: "LP is not majority-locked",
      detail: `Indexer reports ${input.lpLockedPct.toFixed(1)}% of LP locked; the rest can be pulled.`,
      source: "indexer",
    });
  }

  if (holders) {
    if (holders.top1Pct >= 30) {
      flags.push({
        id: "holder-top1-critical",
        severity: "critical",
        title: "One account dominates supply",
        detail: `Largest holder controls ${holders.top1Pct.toFixed(1)}% — a single exit can drain the pool.`,
        source: "holders",
      });
    } else if (holders.top1Pct >= 15) {
      flags.push({
        id: "holder-top1",
        severity: "warn",
        title: "Concentrated largest holder",
        detail: `Top account holds ${holders.top1Pct.toFixed(1)}% of supply.`,
        source: "holders",
      });
    }

    if (holders.top10Pct >= 65) {
      flags.push({
        id: "holder-top10-critical",
        severity: "critical",
        title: "Top 10 accounts control most supply",
        detail: `Top 10 hold ${holders.top10Pct.toFixed(1)}%; distribution is fragile.`,
        source: "holders",
      });
    } else if (holders.top10Pct >= 40) {
      flags.push({
        id: "holder-top10",
        severity: "warn",
        title: "Concentrated holder base",
        detail: `Top 10 accounts hold ${holders.top10Pct.toFixed(1)}%.`,
        source: "holders",
      });
    }
  }

  const mcap = input.mcapUsd;
  const fdv = input.fdvUsd;
  if (mcap && fdv && mcap > 0 && fdv / mcap > 3) {
    flags.push({
      id: "dilution",
      severity: "info",
      title: "Large unlock overhang",
      detail: `FDV is ${(fdv / mcap).toFixed(1)}× circulating market cap; future unlocks can pressure price.`,
      source: "market",
    });
  }

  const symbol = input.symbol ?? "";
  if (!symbol || /[^\x20-\x7E]/.test(symbol) || symbol.length > 16) {
    flags.push({
      id: "symbol-spoof",
      severity: "info",
      title: "Unusual token symbol",
      detail: "Non-ASCII or overlong tickers are a common impersonation tactic.",
      source: "market",
    });
  }
  if (MAJOR_SYMBOLS[symbol.toUpperCase()] === true && !input.name.toLowerCase().startsWith("wrapped ")) {
    flags.push({
      id: "symbol-major",
      severity: "warn",
      title: "Clones a major ticker",
      detail: `Ticker "${symbol}" matches a blue-chip asset; confirm the mint address before trading.`,
      source: "market",
    });
  }

  // Only suppress an indexer signal when the equivalent local rule actually
  // fired; otherwise its independent evidence would silently disappear.
  const fired = new Set(flags.map((flag) => flag.id));
  const covered: RegExp[] = [];
  if (fired.has("liquidity-critical") || fired.has("liquidity-thin")) covered.push(/liquidity/i);
  if (fired.has("mint-authority")) covered.push(/mint/i);
  if (fired.has("freeze-authority")) covered.push(/freeze/i);
  if (fired.has("holder-top1") || fired.has("holder-top1-critical")) covered.push(/single holder|top ?1/i);
  if (fired.has("holder-top10") || fired.has("holder-top10-critical")) covered.push(/top ?10|ownership/i);
  if (fired.has("lp-unlocked")) covered.push(/lp|lock/i);
  if (fired.has("single-pool")) covered.push(/single pool/i);
  const extraRisks = (input.indexerRisks ?? []).filter((risk) => !covered.some((pattern) => pattern.test(risk.name))).slice(0, 2);
  for (const risk of extraRisks) {
    flags.push({
      id: `indexer-${slug(risk.name)}`,
      severity: risk.level === "danger" ? "critical" : risk.level === "warn" ? "warn" : "info",
      title: risk.name,
      detail: risk.description,
      source: "indexer",
    });
  }

  return dedupe(flags);
}

function slug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
}

function dedupe(flags: RiskFlag[]): RiskFlag[] {
  const seen = new Set<string>();
  return flags.filter((flag) => {
    if (seen.has(flag.id)) return false;
    seen.add(flag.id);
    return true;
  });
}

export function riskLevelOf(flags: RiskFlag[]): RiskLevel {
  const max = flags.reduce((acc, flag) => Math.max(acc, severityRank(flag.severity)), 0);
  const warns = flags.filter((flag) => flag.severity === "warn").length;
  if (max >= 3) return "critical";
  if (warns >= 2) return "high";
  if (warns === 1) return "medium";
  return "low";
}

export function countBySeverity(flags: RiskFlag[]): Record<Severity, number> {
  return flags.reduce(
    (acc, flag) => {
      acc[flag.severity] += 1;
      return acc;
    },
    { critical: 0, warn: 0, info: 0 } as Record<Severity, number>,
  );
}

/** Reads a percentage out of loosely-typed indexer payloads. */
export function pct(value: unknown): number | null {
  const n = num(value);
  if (n === null) return null;
  return n >= 0 && n <= 100 ? n : null;
}
