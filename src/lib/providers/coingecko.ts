/**
 * CoinGecko market API (`/coins/*`). These endpoints carry the off-chain market
 * context — market-cap rank, aggregated volume, ATH distance — that a DEX-only
 * view cannot see. One batched request enriches a whole discovery page.
 *
 * Public tier is rate limited to a handful of requests per minute, so results
 * are cached for 10 minutes and failures are non-fatal: the DEX view still
 * renders, flagged as "CoinGecko context unavailable".
 */
import { cached } from "@/lib/cache";
import { num } from "@/lib/format";
import { fetchJson } from "@/lib/http";
import { recordSource } from "@/lib/sources";
import type { Origin } from "@/lib/types";

export interface CoinGeckoMarket {
  id: string;
  symbol: string;
  name: string;
  current_price: number | null;
  market_cap: number | null;
  market_cap_rank: number | null;
  total_volume: number | null;
  ath_change_percentage: number | null;
  ath_date: string | null;
  last_updated: string | null;
}

export interface CoinGeckoMarketsResult {
  items: CoinGeckoMarket[];
  origin: Origin;
  fetchedAt: string;
}

/**
 * CoinGecko keys come in two shapes: Pro/Analyst keys (prefix `CG-`) live on
 * pro-api.coingecko.com with `x-cg-pro-api-key`; demo keys live on
 * api.coingecko.com with `x-cg-demo-api-key`. Auto-detect, with env overrides.
 */
export function isProKey(key: string | undefined = process.env.COINGECKO_API_KEY): boolean {
  if (!key) return false;
  if (process.env.COINGECKO_PLAN === "pro") return true;
  if (process.env.COINGECKO_PLAN === "demo") return false;
  return key.startsWith("CG-");
}

function apiBase(): string {
  if (process.env.COINGECKO_API_BASE) return process.env.COINGECKO_API_BASE.replace(/\/$/, "");
  return isProKey() ? "https://pro-api.coingecko.com/api/v3" : "https://api.coingecko.com/api/v3";
}

function authHeaders(): Record<string, string> {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) return {};
  return isProKey(key) ? { "x-cg-pro-api-key": key } : { "x-cg-demo-api-key": key };
}

export function coinGeckoConfigured(): boolean {
  return Boolean(process.env.COINGECKO_API_KEY);
}

export async function fetchMarketsByIds(ids: string[]): Promise<CoinGeckoMarketsResult> {
  const unique = [...new Set(ids.filter(Boolean))].sort().slice(0, 120);
  if (unique.length === 0) return { items: [], origin: "live", fetchedAt: new Date().toISOString() };

  const hit = await cached(
    `cg:markets:${unique.join(",")}`,
    { ttlMs: 10 * 60_000, staleMs: 12 * 60 * 60 * 1000 },
    async () => {
      const query = new URLSearchParams({
        vs_currency: "usd",
        ids: unique.join(","),
        order: "market_cap_desc",
        per_page: "250",
        page: "1",
        sparkline: "false",
        price_change_percentage: "24h",
      });
      const payload = await fetchJson<CoinGeckoMarket[]>(`${apiBase()}/coins/markets?${query}`, {
        headers: authHeaders(),
        perMinute: 8,
        timeoutMs: 20_000,
        label: "coingecko markets",
      });
      return Array.isArray(payload) ? payload : [];
    },
  );

  recordSource({
    name: "CoinGecko Markets API",
    kind: "coingecko",
    ok: true,
    origin: hit.stale ? "cache" : "live",
    fetchedAt: hit.fetchedAt,
    note: hit.stale ? "served from stale cache after a provider error" : coinGeckoConfigured() ? "API key configured" : "public tier",
  });
  return { items: hit.value, origin: hit.stale ? "cache" : "live", fetchedAt: hit.fetchedAt };
}
