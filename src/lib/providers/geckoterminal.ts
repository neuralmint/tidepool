/**
 * GeckoTerminal / CoinGecko Onchain public DEX API.
 *
 * Keyless equivalent of the CoinGecko `/onchain/networks/solana/*` endpoints
 * (same dataset, published for public use at 30 req/min). When
 * COINGECKO_API_KEY is set, `onchainBase()` in `coingecko.ts` can be used
 * instead; the normalized shapes are identical.
 */
import { cached } from "@/lib/cache";
import { num } from "@/lib/format";
import { fetchJson } from "@/lib/http";
import { recordSource } from "@/lib/sources";
import type { Candle, ChangeSet, Origin, PoolRef, TokenRef, TxnSet } from "@/lib/types";

const NET = "solana";

interface DexEndpoint {
  base: string;
  headers: Record<string, string>;
  perMinute: number;
  name: string;
  note: string;
}

/**
 * One key config, two backends with identical response shapes:
 *  - with a CoinGecko key -> the official /onchain endpoints on the Pro/Demo host
 *  - without a key      -> GeckoTerminal's keyless public mirror of that data
 */
export function dexEndpoint(): DexEndpoint {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) {
    return {
      base: "https://api.geckoterminal.com/api/v2",
      headers: {},
      perMinute: 26,
      name: "GeckoTerminal DEX API",
      note: "keyless public DEX API",
    };
  }
  const isPro = process.env.COINGECKO_PLAN === "pro" || key.startsWith("CG-");
  return {
    base: isPro ? "https://pro-api.coingecko.com/api/v3/onchain" : "https://api.coingecko.com/api/v3/onchain",
    headers: isPro ? { "x-cg-pro-api-key": key } : { "x-cg-demo-api-key": key },
    perMinute: isPro ? 120 : 26,
    name: isPro ? "CoinGecko Onchain API (Pro)" : "CoinGecko Onchain API (Demo)",
    note: isPro ? "authenticated Coingecko API plan" : "demo key",
  };
}

export const MAJOR_MINTS: Record<string, true> = {
  So11111111111111111111111111111111111111112: true, // wSOL
  EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: true, // USDC
  Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB: true, // USDT
  "3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh": true, // wBTC
  "7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs": true, // wETH
};

interface GtTokenAttrs {
  address?: string;
  name?: string;
  symbol?: string;
  decimals?: number;
  image_url?: string | null;
  coingecko_coin_id?: string | null;
}

interface GtPoolAttrs {
  base_token_price_usd?: string | null;
  quote_token_price_usd?: string | null;
  address?: string;
  name?: string;
  pool_created_at?: string | null;
  fdv_usd?: string | null;
  market_cap_usd?: string | null;
  price_change_percentage?: Record<string, string | null>;
  transactions?: Record<string, { buys?: number; sells?: number; buyers?: number; sellers?: number }>;
  volume_usd?: Record<string, string | null>;
  reserve_in_usd?: string | null;
}

interface GtTokenInfoAttrs extends GtTokenAttrs {
  total_supply?: string | null;
  normalized_total_supply?: string | null;
  price_usd?: string | null;
  fdv_usd?: string | null;
  total_reserve_in_usd?: string | null;
  volume_usd?: Record<string, string | null>;
  market_cap_usd?: string | null;
  price_change_percentage?: Record<string, string | null>;
  description?: string | null;
  websites?: string[] | null;
}

interface GtRelationship {
  data?: { id: string; type: string } | null;
}

export interface GtPoolResource {
  id: string;
  attributes: GtPoolAttrs;
  relationships?: Record<string, GtRelationship>;
}

export interface GtIncluded {
  id: string;
  type: string;
  attributes: GtTokenAttrs & { name?: string };
}

export interface GtTokenResource {
  id: string;
  attributes: GtTokenInfoAttrs;
}

interface GtList<T> {
  data: T[];
  included?: GtIncluded[];
}

function tokenFromIncluded(id: string, included: GtIncluded[]): TokenRef {
  const match = included.find((item) => item.type === "token" && item.id === id);
  const attrs = match?.attributes ?? {};
  const address = attrs.address ?? id.replace(/^solana_/, "");
  return {
    address,
    name: attrs.name ?? "Unknown",
    symbol: attrs.symbol ?? "?",
    imageUrl: attrs.image_url ?? null,
    coingeckoId: attrs.coingecko_coin_id ?? null,
  };
}

function changesFrom(raw: Record<string, string | null> | undefined): ChangeSet {
  return {
    m5: num(raw?.m5),
    m15: num(raw?.m15),
    h1: num(raw?.h1),
    h6: num(raw?.h6),
    h24: num(raw?.h24),
  };
}

function txnsFrom(raw: GtPoolAttrs["transactions"]): TxnSet {
  const h24 = raw?.h24 ?? {};
  return {
    buys: h24.buys ?? 0,
    sells: h24.sells ?? 0,
    buyers: h24.buyers ?? 0,
    sellers: h24.sellers ?? 0,
  };
}

export function normalizePool(resource: GtPoolResource, included: GtIncluded[]): PoolRef {
  const attrs = resource.attributes;
  const baseId = resource.relationships?.base_token?.data?.id ?? "";
  const quoteId = resource.relationships?.quote_token?.data?.id ?? "";
  const dexId = resource.relationships?.dex?.data?.id ?? "unknown";
  const dexName = included.find((item) => item.type === "dex" && item.id === dexId)?.attributes?.name ?? dexId;

  return {
    address: attrs.address ?? resource.id.replace(/^solana_/, ""),
    name: attrs.name ?? "Unknown pool",
    dexId,
    dexName,
    base: tokenFromIncluded(baseId, included),
    quote: tokenFromIncluded(quoteId, included),
    priceUsd: num(attrs.base_token_price_usd),
    quotePriceUsd: num(attrs.quote_token_price_usd),
    liquidityUsd: num(attrs.reserve_in_usd),
    volume24hUsd: num(attrs.volume_usd?.h24),
    mcapUsd: num(attrs.market_cap_usd),
    fdvUsd: num(attrs.fdv_usd),
    createdAt: attrs.pool_created_at ?? null,
    change: changesFrom(attrs.price_change_percentage),
    txns: txnsFrom(attrs.transactions),
  };
}

/**
 * A pool's tradable long-tail side. Returns null when both sides are majors
 * (e.g. a SOL/USDC pool) so discovery never ranks wrapped assets.
 */
export function longTailSide(pool: PoolRef): { token: TokenRef; priceUsd: number | null } | null {
  const baseMajor = MAJOR_MINTS[pool.base.address] === true;
  const quoteMajor = MAJOR_MINTS[pool.quote.address] === true;
  if (!baseMajor) return { token: pool.base, priceUsd: pool.priceUsd };
  if (!quoteMajor) return { token: pool.quote, priceUsd: pool.quotePriceUsd };
  return null;
}

async function getList<T>(
  path: string,
  key: string,
  ttlMs: number,
): Promise<{ items: T[]; included: GtIncluded[]; origin: Origin; fetchedAt: string }> {
  const hit = await cached(key, { ttlMs, staleMs: 6 * 60 * 60 * 1000 }, async () => {
    const endpoint = dexEndpoint();
    const payload = await fetchJson<GtList<T>>(`${endpoint.base}${path}`, {
      headers: endpoint.headers,
      perMinute: endpoint.perMinute,
      timeoutMs: 20_000,
      label: `${endpoint.name} ${path}`,
    });
    return { data: payload.data ?? [], included: payload.included ?? [] };
  });
  const endpoint = dexEndpoint();
  recordSource({
    name: endpoint.name,
    kind: "geckoterminal",
    ok: true,
    origin: hit.stale ? "cache" : "live",
    fetchedAt: hit.fetchedAt,
    note: hit.stale ? "served from stale cache after a provider error" : endpoint.note,
  });
  return { items: hit.value.data, included: hit.value.included, origin: hit.stale ? "cache" : "live", fetchedAt: hit.fetchedAt };
}

export interface PoolUniverse {
  pools: PoolRef[];
  origin: Origin;
  fetchedAt: string;
  warnings: string[];
}

/** New, trending and top-volume Solana pools in one deduped snapshot. */
export async function fetchPoolUniverse(): Promise<PoolUniverse> {
  const paths = [
    { path: `/networks/${NET}/trending_pools?page=1&include=base_token,quote_token,dex`, key: "gt:trending:p1:v2" },
    { path: `/networks/${NET}/trending_pools?page=2&include=base_token,quote_token,dex`, key: "gt:trending:p2:v2" },
    { path: `/networks/${NET}/new_pools?page=1&include=base_token,quote_token,dex`, key: "gt:new:p1:v2" },
    { path: `/networks/${NET}/new_pools?page=2&include=base_token,quote_token,dex`, key: "gt:new:p2:v2" },
    { path: `/networks/${NET}/new_pools?page=3&include=base_token,quote_token,dex`, key: "gt:new:p3:v2" },
    { path: `/networks/${NET}/pools?page=1&sort=h24_volume_usd_desc&include=base_token,quote_token,dex`, key: "gt:topvol:p1:v2" },
    { path: `/networks/${NET}/pools?page=2&sort=h24_volume_usd_desc&include=base_token,quote_token,dex`, key: "gt:topvol:p2:v2" },
    { path: `/networks/${NET}/pools?page=3&sort=h24_volume_usd_desc&include=base_token,quote_token,dex`, key: "gt:topvol:p3:v2" },
  ];

  const settled = await Promise.allSettled(paths.map((entry) => getList<GtPoolResource>(entry.path, entry.key, 150_000)));
  const warnings: string[] = [];
  const pools: PoolRef[] = [];
  let origin: Origin = "live";
  let fetchedAt = new Date().toISOString();

  settled.forEach((result, index) => {
    if (result.status === "rejected") {
      warnings.push(`${paths[index].key} unavailable: ${result.reason instanceof Error ? result.reason.message : "unknown error"}`);
      return;
    }
    const { items, included, origin: o, fetchedAt: f } = result.value;
    origin = o === "cache" ? "cache" : origin;
    fetchedAt = f;
    for (const item of items) pools.push(normalizePool(item, included));
  });

  if (pools.length === 0) {
    throw new Error(warnings[0] ?? "GeckoTerminal returned no pools");
  }
  return { pools, origin, fetchedAt, warnings };
}

export interface RawTokenInfo {
  address: string;
  name: string;
  symbol: string;
  imageUrl: string | null;
  coingeckoId: string | null;
  decimals: number | null;
  priceUsd: number | null;
  liquidityUsd: number | null;
  volume24hUsd: number | null;
  mcapUsd: number | null;
  fdvUsd: number | null;
  change: ChangeSet;
  description: string | null;
  websites: string[];
  origin: Origin;
  fetchedAt: string;
}

export async function fetchTokenInfo(address: string): Promise<RawTokenInfo> {
  const hit = await cached(
    `gt:token:${address}:v2`,
    { ttlMs: 120_000, staleMs: 6 * 60 * 60 * 1000 },
    async () => {
      const endpoint = dexEndpoint();
      const payload = await fetchJson<{ data: GtTokenResource }>(
        `${endpoint.base}/networks/${NET}/tokens/${address}?include=top_pools`,
        { headers: endpoint.headers, perMinute: endpoint.perMinute, timeoutMs: 20_000, label: `onchain token ${address}` },
      );
      return payload.data;
    },
  );
  const attrs = hit.value.attributes;
  const endpoint = dexEndpoint();
  recordSource({
    name: endpoint.name,
    kind: "geckoterminal",
    ok: true,
    origin: hit.stale ? "cache" : "live",
    fetchedAt: hit.fetchedAt,
    note: hit.stale ? "served from stale cache after a provider error" : endpoint.note,
  });
  return {
    address: attrs.address ?? address,
    name: attrs.name ?? "Unknown token",
    symbol: attrs.symbol ?? "?",
    imageUrl: attrs.image_url ?? null,
    coingeckoId: attrs.coingecko_coin_id ?? null,
    decimals: attrs.decimals ?? null,
    priceUsd: num(attrs.price_usd),
    liquidityUsd: num(attrs.total_reserve_in_usd),
    volume24hUsd: num(attrs.volume_usd?.h24),
    mcapUsd: num(attrs.market_cap_usd),
    fdvUsd: num(attrs.fdv_usd),
    change: changesFrom(attrs.price_change_percentage),
    description: attrs.description ?? null,
    websites: Array.isArray(attrs.websites) ? attrs.websites.filter((site) => typeof site === "string") : [],
    origin: hit.stale ? "cache" : "live",
    fetchedAt: hit.fetchedAt,
  };
}

export interface TokenPoolMap {
  pools: PoolRef[];
  /** True when the last page was short, i.e. no further pools exist. */
  complete: boolean;
  pages: number;
  origin: Origin;
  fetchedAt: string;
}

/** Token pools are paginated at 20 per page; read up to 3 pages (60 pools). */
export async function fetchTokenPools(address: string): Promise<TokenPoolMap> {
  const seen = new Map<string, PoolRef>();
  let origin: Origin = "live";
  let fetchedAt = new Date().toISOString();
  let pages = 0;
  let complete = false;

  for (let page = 1; page <= 3; page++) {
    const result = await getList<GtPoolResource>(
      `/networks/${NET}/tokens/${address}/pools?page=${page}&include=base_token,quote_token,dex`,
      `gt:tokenpools:${address}:p${page}:v3`,
      150_000,
    );
    pages = page;
    origin = result.origin;
    fetchedAt = result.fetchedAt;
    for (const item of result.items) {
      const pool = normalizePool(item, result.included);
      seen.set(pool.address, pool);
    }
    if (result.items.length < 20) {
      complete = true;
      break;
    }
  }

  return { pools: [...seen.values()], complete, pages, origin, fetchedAt };
}

export async function fetchOhlcv(poolAddress: string): Promise<{ candles: Candle[]; origin: Origin; fetchedAt: string }> {
  const hit = await cached(
    `gt:ohlcv:${poolAddress}:v1`,
    { ttlMs: 120_000, staleMs: 6 * 60 * 60 * 1000 },
    async () => {
      const endpoint = dexEndpoint();
      const payload = await fetchJson<{ data: { attributes: { ohlcv_list: number[][] } } }>(
        `${endpoint.base}/networks/${NET}/pools/${poolAddress}/ohlcv/hour?aggregate=1&limit=48&currency=usd`,
        { headers: endpoint.headers, perMinute: endpoint.perMinute, timeoutMs: 20_000, label: `onchain ohlcv ${poolAddress}` },
      );
      return payload.data.attributes.ohlcv_list ?? [];
    },
  );
  const candles: Candle[] = hit.value
    .filter((row) => Array.isArray(row) && row.length >= 5 && row.every((n) => Number.isFinite(n)))
    .map((row) => ({ t: row[0] * 1000, o: row[1], h: row[2], l: row[3], c: row[4], v: row[5] ?? 0 }))
    .sort((a, b) => a.t - b.t);
  return { candles, origin: hit.stale ? "cache" : "live", fetchedAt: hit.fetchedAt };
}

export interface PoolSnapshot {
  address: string;
  baseAddress: string;
  quoteAddress: string;
  basePriceUsd: number | null;
  quotePriceUsd: number | null;
  liquidityUsd: number | null;
  volume24hUsd: number | null;
  origin: Origin;
  fetchedAt: string;
}

/** One pool, used so watchlist alerts and the exit report share a depth source. */
export async function fetchPoolSnapshot(address: string): Promise<PoolSnapshot> {
  const hit = await cached(
    `gt:pool:${address}:v1`,
    { ttlMs: 45_000, staleMs: 60 * 60 * 1000 },
    async () => {
      const endpoint = dexEndpoint();
      const payload = await fetchJson<{ data: GtPoolResource; included?: GtIncluded[] }>(
        `${endpoint.base}/networks/${NET}/pools/${address}?include=base_token,quote_token,dex`,
        { headers: endpoint.headers, perMinute: endpoint.perMinute, timeoutMs: 20_000, label: `onchain pool ${address}` },
      );
      return normalizePool(payload.data, payload.included ?? []);
    },
  );
  const pool = hit.value;
  recordSource({
    name: dexEndpoint().name,
    kind: "geckoterminal",
    ok: true,
    origin: hit.stale ? "cache" : "live",
    fetchedAt: hit.fetchedAt,
    note: hit.stale ? "served from stale cache after a provider error" : dexEndpoint().note,
  });
  return {
    address: pool.address,
    baseAddress: pool.base.address,
    quoteAddress: pool.quote.address,
    basePriceUsd: pool.priceUsd,
    quotePriceUsd: pool.quotePriceUsd,
    liquidityUsd: pool.liquidityUsd,
    volume24hUsd: pool.volume24hUsd,
    origin: hit.stale ? "cache" : "live",
    fetchedAt: hit.fetchedAt,
  };
}

export interface MultiTokenPoint {
  address: string;
  name: string;
  symbol: string;
  imageUrl: string | null;
  priceUsd: number | null;
  liquidityUsd: number | null;
  volume24hUsd: number | null;
  mcapUsd: number | null;
  fdvUsd: number | null;
}

/** Batch token snapshots (max 30 addresses) used by watchlist scans. */
export async function fetchTokensMulti(addresses: string[]): Promise<{ tokens: MultiTokenPoint[]; origin: Origin; fetchedAt: string }> {
  const unique = [...new Set(addresses)].slice(0, 30);
  if (unique.length === 0) return { tokens: [], origin: "live", fetchedAt: new Date().toISOString() };
  const hit = await cached(
    `gt:multi:${unique.slice().sort().join(",")}`,
    { ttlMs: 45_000, staleMs: 60 * 60 * 1000 },
    async () => {
      const endpoint = dexEndpoint();
      const payload = await fetchJson<{ data: GtTokenResource[] }>(
        `${endpoint.base}/networks/${NET}/tokens/multi/${unique.join(",")}`,
        { headers: endpoint.headers, perMinute: endpoint.perMinute, timeoutMs: 20_000, label: "onchain tokens multi" },
      );
      return payload.data ?? [];
    },
  );
  const tokens = hit.value.map((resource) => {
    const attrs = resource.attributes;
    return {
      address: attrs.address ?? resource.id.replace(/^solana_/, ""),
      name: attrs.name ?? "Unknown",
      symbol: attrs.symbol ?? "?",
      imageUrl: attrs.image_url ?? null,
      priceUsd: num(attrs.price_usd),
      liquidityUsd: num(attrs.total_reserve_in_usd),
      volume24hUsd: num(attrs.volume_usd?.h24),
      mcapUsd: num(attrs.market_cap_usd),
      fdvUsd: num(attrs.fdv_usd),
    };
  });
  const endpoint = dexEndpoint();
  recordSource({
    name: endpoint.name,
    kind: "geckoterminal",
    ok: true,
    origin: hit.stale ? "cache" : "live",
    fetchedAt: hit.fetchedAt,
    note: hit.stale ? "served from stale cache after a provider error" : endpoint.note,
  });
  return { tokens, origin: hit.stale ? "cache" : "live", fetchedAt: hit.fetchedAt };
}
