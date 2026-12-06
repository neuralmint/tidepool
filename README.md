# Tidepool — the $10,000 exit test for Solana's long tail

**Live demo:** `https://tidepool-pearl.vercel.app` — see `DEPLOY.md`. The repo also runs locally in one command.

**One-line pitch:** Tidepool scores long-tail Solana tokens by whether you can actually get out — modelling a $10,000 sell against real DEX depth, then flagging the markets where reported volume outruns the liquidity that could absorb it.

> **The insight:** roughly half of long-tail Solana tokens cannot absorb a $10k sell without double-digit slippage, and the tape runs roughly **90× the exit depth** behind it.
>
> Snapshot **2026-12-06 16:19 UTC** at deploy, 160 Solana pool records → 36 scored tokens: median $10k impact **9.8%**, **47%** of tokens above 10% impact, **1.1¢** of 10%-impact exit depth per $1 of 24h volume (**~88×**). An earlier, narrower 16-token sample the same day measured **11.8% / 56.2% / 1.2¢**. Values move with the market; the sample size and timestamp are printed on the page.

![Tidepool home: the $10k exit test](docs/screenshots/home.png)

| The mirage board | A token exit report |
| --- | --- |
| ![Mirage board](docs/screenshots/mirage-board.png) | ![Exit report](docs/screenshots/token-report.png) |

![Shareable exit card](docs/screenshots/share-card.png)

A **silent, captioned preview** (1:05) is included at `docs/demo-preview.mp4` (recorded by `npm run demo:record`). The submission video is the narrated version the team records from `DEMO_SCRIPT.md`; the preview is not a substitute, and its on-screen numbers drift with the market.

---

## Why this is not another screener

Most long-tail dashboards rank price, volume or momentum. Those are quotes, not outcomes. Tidepool makes one question the product:

> **If I buy this, can I get out?**

Every page is built around that: the $10k impact on the card, the exit ladder at 1/5/10%, the ratio of exit depth to 24h volume, holder concentration, mint authority, and a share card that states the verdict in one sentence. The full token board exists as evidence, not as the pitch.

## Quick start

```bash
npm install
cp .env.example .env.local        # optional: add COINGECKO_API_KEY
npm run dev                       # http://localhost:3000
```

Without a key, Tidepool uses the keyless public DEX data (GeckoTerminal) and CoinGecko's public markets endpoint. With a Coingecko **Analyst/Pro** key it calls `https://pro-api.coingecko.com/api/v3` with the `x-cg-pro-api-key` header, including the `/onchain` endpoints.

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm test` | 58 deterministic unit tests (exit math, scoring, risk, alerts, cache, store, cards, fixtures) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run warm` | Pre-fetch discovery + top token reports into the disk cache |
| `npm run screenshots` | Re-capture `docs/screenshots/*.png` with Playwright (server must be running) |
| `npm run demo:record` | Record the captioned walkthrough to `docs/demo-preview.mp4` (Playwright + ffmpeg) |

### Configuration (`.env.local`, never committed)

```ini
TIDEPOOL_MODE=live                 # live | mock
COINGECKO_API_KEY=                 # Coingecko Analyst/Pro key (server-side only)
# COINGECKO_PLAN=pro               # auto-detected from the CG- prefix
# SOLANA_RPC_URL=https://...       # recommended for heavier use
# TIDEPOOL_DATA_DIR=/absolute/path # cache + watchlist store
TIDEPOOL_MIN_LIQUIDITY=15000
TIDEPOOL_MAX_MCAP=150000000
```

`.env.example` contains placeholders only. No key is shipped in the repo, and `.env.local` is gitignored.

## How CoinGecko API is used

CoinGecko is the data backbone, not a badge:

| CoinGecko surface | Used for | Where |
| --- | --- | --- |
| **Onchain API** `/api/v3/onchain/networks/solana/*` | Pool universe (trending, newest, top-volume), token metadata, per-token pool maps, 48h OHLCV, reserves, trade counts | `src/lib/providers/geckoterminal.ts` |
| **Markets API** `/api/v3/coins/markets` | Market-cap rank, aggregate volume, ATH distance, cross-market reference price vs the DEX print | `src/lib/providers/coingecko.ts` |
| **Keyless fallback** GeckoTerminal public API | The same onchain dataset when no key is configured | same provider, `dexEndpoint()` |

- With a key, all onchain calls go to `pro-api.coingecko.com` with `x-cg-pro-api-key`; without one they go to `api.geckoterminal.com` with the keyless public limits.
- Requests are rate-gated per origin, retried on 429/5xx, and cached on disk with stale-while-revalidate. A rate limit degrades to a **labelled cached snapshot**, never to invented data.
- Discovery reads 8 pool pages (trending 1–2, newest 1–3, top-volume 1–3), dedupes pools, then enriches up to 120 CoinGecko-listed mints in a single batched `/coins/markets` request.
- Every token page shows its source list, origin (`live` / `cache` / `mock`) and fetch time.

## How Solana is used

- **SPL mint state via JSON-RPC** (`getAccountInfo` with `jsonParsed`): mint authority, freeze authority, decimals and supply — the on-chain facts that decide whether a token can be diluted or frozen. Rendered per token and fed into the risk engine.
- **Holder distribution via `getTokenLargestAccounts`**: top-20 token accounts, used as a fallback when the indexer view is unavailable; the UI states which source produced the distribution and warns that raw accounts can include pool vaults.
- **RugCheck indexer** (Solana-native): labelled top holders, LP lock percentage and community risk flags, always attributed.
- **Solscan deep links + QR** on every token page and share card, so a reader can verify the mint on-chain.
- The exit model itself is Solana-specific: AMM pools on Raydium/Orca/PumpSwap/Meteora are constant-product or concentrated; the estimate uses each pool's real USD reserve from CoinGecko's Solana onchain data.

## Methodology

For a balanced constant-product pool with USD liquidity `L`, selling `v` USD moves the price by:

```
impact(v) = v / (L/2 + v)        depth(d) = d · L / (2 · (1 − d))
```

- **$10k impact**: `impact(10_000)` on the deepest pool where the token is the base asset.
- **Exit ladder**: largest sell staying inside 1% / 5% / 10% impact.
- **Coverage**: `depth(0.10) / 24h volume` — how many dollars of exit depth exist per dollar traded.
- **Exit Score (0–100)**: exit depth 32, volume-backed-by-depth 24, holder distribution 18, liquidity spread 14, exit pressure 12; missing factors reduce *coverage*, not the score; risk flags subtract up to 45 points.
- **Verdicts**: clean (<3% on $10k), workable (3–10%), thin (10–25%), trap (≥25%).
- **Risk rules** (deterministic, sourced): live mint/freeze authority, thin/critical depth, mirage volume (>20× / >100× exit depth), holder concentration (top-1/top-10), unlocked LP on young small pools, single-pool liquidity, FDV overhang, ticker impersonation, indexer risks.

Read the in-app **Method** page for the full rule list and limitations. The model is an estimate, not a quote: routes split across pools, concentrated liquidity differs from x·y=k, and the market moves after the snapshot.

## Data modes

| Mode | Behaviour |
| --- | --- |
| `live` (default) | Real CoinGecko/GeckoTerminal/Solana calls, with disk cache and labelled stale fallback. |
| `mock` | Deterministic synthetic fixtures, prominently labelled in the header, page banner and API responses. Used by tests and safe offline demos. Never silently substituted in live mode. |

## Architecture

```
Next.js 15 App Router (server components + route handlers)
├── src/lib/providers/     CoinGecko onchain, CoinGecko markets, Solana RPC, RugCheck, mock
├── src/lib/exit.ts        constant-product exit math (pure, tested)
├── src/lib/scoring.ts     Exit Score factors + penalties
├── src/lib/risk.ts        deterministic risk rules with provenance
├── src/lib/discovery.ts   pool grouping, long-tail filters, CoinGecko enrichment
├── src/lib/detail.ts      token report assembly
├── src/lib/cache.ts       memory + disk cache, single-flight, stale-while-revalidate
├── src/lib/store.ts       watchlist/alerts JSON store, serialised writes
├── src/lib/brief.ts       SVG/PNG share card (resvg + QR)
└── src/app/api/*          discover, token, watchlist, alerts, export, brief, health
```

No database, no auth, no paid infrastructure. Local state is a JSON file; on serverless it moves to `/tmp` (see `DEPLOY.md`).

## Testing and verification

```
npm test          # 8 files, 58 tests
npm run typecheck # clean
npm run build     # production build, 12 routes
```

Live checks used during development (Analyst key, 2026-12-06): `/api/discover` 200 with 36–37 tokens / 160 pool records; `/api/token/<mint>` 200 with pools, OHLCV, holders, mint state and CoinGecko context; `/api/brief/<mint>?format=png` 200 (1200×640 PNG); `/api/export?format=csv` and `/api/health` 200.

## Attribution

- **Data provided by [CoinGecko](https://www.coingecko.com)** — market and DEX data.
- **Powered by [CoinGecko API](https://www.coingecko.com/en/api)** — when a Coingecko API key is configured.
- **On-chain data provided by [GeckoTerminal](https://www.geckoterminal.com)** — keyless mode.
- Onchain reads via the Solana JSON-RPC endpoint; holder labels and indexer risks by RugCheck.

The attribution is rendered in the site footer, on every token report, inside every share card, and here. Tidepool is an independent hackathon project, **not affiliated with or endorsed by CoinGecko**.

## What was built during the hackathon (1–15 Dec 2026)

Everything in this repository: product thesis, exit model, scoring and risk engines, data providers, caching, UI, share-card renderer, tests, scripts, screenshots and the recorded walkthrough. No pre-existing codebase was reused; third-party dependencies are listed in `package.json`.

## Limitations

- The impact estimate is conservative and pool-level; it does not simulate split routes, concentrated liquidity or MEV.
- Holder data is a timestamped snapshot and may include pool vaults on the RPC path.
- Discovery is a sample of trending/new/top-volume pools, not the entire Solana universe; sample size is printed everywhere.
- Public RPC and keyless endpoints are rate limited; cached values are labelled and never replaced by fixtures.
- Watchlists are local (and ephemeral on serverless). There is no wallet connection, no trading and no custody — by design: this is an analytics and media tool.
