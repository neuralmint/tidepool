# Architecture

## Product in one sentence

Tidepool turns CoinGecko's Solana pool data into an **exitability** report: what a $10,000 sell does to each long-tail token's price, how much 24h volume sits beyond the exit depth, and which on-chain facts make the exit worse.

## System diagram

```
                        ┌─────────────────────────────────────────┐
  Browser ─────────────▶│ Next.js 15 App Router (server)          │
  (RSC + small clients) │                                         │
                        │  /                broadsheet front page  │
                        │  /token/[mint]    case file + simulator │
                        │  /watchlist       baselines + alerts    │
                        │  /card/[mint]     poster preview        │
                        │  /method          model + limitations   │
                        │                                         │
                        │  route handlers: discover, token,       │
                        │  watchlist, alerts, export, brief,      │
                        │  health                                 │
                        └───────┬───────────────────┬─────────────┘
                                │                   │
              ┌─────────────────▼──────┐   ┌────────▼──────────────┐
              │ providers              │   │ lib (pure domain)      │
              │  coingecko.ts  markets │   │  exit.ts  math         │
              │  geckoterminal onchain │   │  scoring.ts            │
              │  solana.ts     RPC     │   │  risk.ts               │
              │  rugcheck.ts   labels  │   │  alerts.ts             │
              │  mock.ts       fixture │   │  discovery.ts / detail │
              └───────┬────────────────┘   └────────┬──────────────┘
                      │                             │
              ┌───────▼────────┐            ┌───────▼───────────┐
              │ HTTP gate       │            │ cache + store     │
              │ per-origin rate │            │ memory + JSON disk│
              │ 429 backoff     │            │ stale-while-reval │
              └───────┬────────┘            └───────────────────┘
                      │
   ┌──────────────────┼──────────────────┬──────────────────┐
   ▼                  ▼                  ▼                  ▼
CoinGecko        GeckoTerminal       Solana RPC          RugCheck
/onchain         (keyless mirror)    getAccountInfo      token report
/coins/markets                      getTokenLargest…
```

## Request lifecycle

### `GET /api/discover` (and `/`)

1. `fetchPoolUniverse()` requests 8 pages in parallel through the gate: trending 1–2, newest 1–3, top-volume 1–3, with `include=base_token,quote_token,dex`.
2. Pools are deduped by address and grouped by long-tail token (the non-major side of each pool). The deepest pool becomes the representative; liquidity and volume are summed across indexed pools.
3. Long-tail filters: liquidity ≥ `TIDEPOOL_MIN_LIQUIDITY` (15k), market cap/FDV ≤ `TIDEPOOL_MAX_MCAP` (150M), pool age ≥ 15m, majors/stablecoins excluded.
4. One batched CoinGecko `/coins/markets` call enriches every candidate with a `coingecko_coin_id` (up to 120 ids).
5. Risk flags are computed; the Exit Score is computed from depth, coverage, distribution (unknown on discovery), spread (deferred when the pool map is incomplete), and flow; penalties apply.
6. Results are sorted by score, sliced to 80, and aggregate exit stats are computed for the hero.

### `GET /api/token/[mint]`

1. Token metadata from the onchain token endpoint.
2. The pool map for the mint — up to three 20-pool pages; `complete` is false when the cap is reached.
3. In parallel: RugCheck report, Solana mint state, 48h OHLCV from the deepest token-side pool, CoinGecko markets reference.
4. Holders: RugCheck's labelled top holders, else `getTokenLargestAccounts` with supply from the mint account.
5. `buildSummary()` runs the same risk/score pipeline with `poolsKnown` set from the pagination completeness flag, so single-pool and spread factors are only asserted when the map is complete.
6. The response adds pools, holders, mint state, description, websites and candles.

### `POST /api/alerts`

One batched `tokens/multi` request for all watchlisted mints (max 30) provides price, total reserve and 24h volume. The pure alert engine compares each point with the stored baseline, applies thresholds and a per-token/per-kind cooldown, and appends events.

## Exit model

`impact(v) = v / (L/2 + v)`, `depth(d) = d·L / (2·(1−d))`, where `L` is the deepest token-side pool's USD reserve.

Rationale: a balanced constant-product pool holds roughly half its USD value in the quote asset; selling `v` USD of base moves price by `v/(Q+v)`. The model is deliberately conservative: it uses one pool's total indexed liquidity, while real routers split orders and concentrated pools have different curves. The UI repeats this on every surface, including the PNG.

## Scoring

| Factor | Weight | Input | Why |
| --- | --- | --- | --- |
| Exit depth | 32 | `log10(depth10 / 500) / log10(400)` | The direct answer to “can I leave?” |
| Volume backed by depth | 24 | `depth10 / volume24h` | Separates real turnover from a treadmill |
| Holder distribution | 18 | top-10 share | Concentrated supply = crowded exit |
| Liquidity spread | 14 | `1 − topPoolShare` | One pool is a single point of failure |
| Exit pressure | 12 | 24h buy share | Sell-heavy flow signals a crowded door |

Missing inputs (e.g. no holder scan) reduce `coverage`, not the score. Risk penalties are subtracted after normalisation, capped at 45 points.

## Risk rules

Deterministic and attributable: mint/freeze authority (RPC), critical/thin depth, mirage volume (>20×, >100× depth), top-1/top-10 concentration, unlocked LP on young small pools, single-pool liquidity, FDV overhang, unusual/impersonating tickers, and indexer risks. Each flag carries `source ∈ {onchain, pool, market, holders, indexer}` rendered in the UI.

## Caching and rate limiting

- Two layers: `globalThis` memory map + hashed JSON files under `data/cache` (or `/tmp/tidepool` on serverless).
- TTLs: pool lists 150s, token metadata/pools 120–150s, OHLCV 120s, markets 10min, mint state 10min, holders 20–30min. Stale windows extend to 6–24h.
- `cached()` coalesces concurrent misses (single-flight) and returns `{value, fetchedAt, stale}`.
- On loader failure, a stale entry inside its stale window is served and labelled; outside it, the error propagates and the UI explains it.
- The HTTP gate enforces a per-origin minimum interval (keyless DEX 26/min, Pro onchain 120/min, markets 8/min, RPC 30/min), retries 429/5xx with backoff, and honours `Retry-After`.
- No cache path ever writes synthetic data. Mock data only comes from `TIDEPOOL_MODE=mock`.

## Storage

`data/store.json` holds watchlist baselines, alert rules and the last 300 alerts. Reads and writes are serialised through a promise queue; writes are atomic (`tmp` + rename). A corrupt file is discarded and replaced with defaults. On read-only filesystems the same structure is kept in per-instance memory, so the demo works but is not durable.

## Failure modes

| Failure | Behaviour |
| --- | --- |
| CoinGecko 429 | Gate backs off; cached page served with `origin: "cache"` and a note. UI shows a banner only when the whole request fails. |
| Public Solana RPC throttled | Mint state falls back to the indexer, holders fall back to the indexer, then to “unavailable”; the page still renders. |
| RugCheck slow/unavailable | Token page renders without holder labels; a warning is listed in “Sources”. |
| No CoinGecko market listing | Cross-market panel shows the long-tail explanation; DEX data is unaffected. |
| Token not indexed | Clear 404 with a retry path. |
| Wrong/absent API key | Keyless mode, detected automatically; `/api/health` reports the active source. |

## Security and privacy

- No accounts, no wallet connection, no custody, no trading.
- The API key is read server-side only, never serialised into a response or client bundle, and `.env.local` is gitignored.
- All outbound requests are read-only and have timeouts; no user-supplied URL is fetched.
- The only user writes are watchlist mutations, validated for Solana address shape and numeric fields.
- Export endpoints return the user's own watchlist; nothing is shared externally.

## Testing strategy

Pure domain code is tested directly (exit math, scoring, risk, alerts, grouping, formatting, card escaping). Infrastructure is tested through seams: cache TTL/stale/single-flight, store serialisation/corruption recovery, mock fixture consistency and PNG generation. Live providers are exercised manually against real endpoints; tests never hit the network, so `npm test` is deterministic and fast (<2s).
