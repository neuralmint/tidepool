# Tidepool — The Exit Ledger

**Live demo:** `https://tidepool-pearl.vercel.app` — see `DEPLOY.md`. The repo also runs locally in one command.

**One-line pitch:** a broadsheet on Solana exit liquidity — Tidepool prices a $10,000 sell against real DEX depth and prints the tokens where the tape has no door.

> **A quote is not a door.** Across the current sample, nearly half of long-tail Solana tokens cannot absorb a $10,000 sell without double-digit slippage — and the aggregate 24h tape runs about **76× the exit depth** behind it.
>
> Snapshot **2026-12-06 18:29 UTC**, live Coingecko Analyst key: 160 Solana pool records → **35 scored tokens**; median $10k impact **9.4%**; **46%** of tokens above 10% impact; combined 24h volume **$110.0M** against **$1.4M** of 10%-impact exit depth → **1.3¢ of exit depth per $1 traded (~76×)**. An earlier 16-token validation the same day measured **11.8% / 56.2% / 1.2¢**. Values move with the market; sample size and timestamp are printed on every page.

![Tidepool — The Exit Ledger front page](docs/screenshots/home.png)

| The evidence board | A case file |
| --- | --- |
| ![The evidence board](docs/screenshots/mirage-board.png) | ![A token case file](docs/screenshots/token-report.png) |

![The shareable exit poster](docs/screenshots/share-card.png)

The **67-second cut** is at `docs/demo-final.mp4` — 1920×1080, 30 fps, with a synthesized voice-over and score, cut from real product interactions. A 14-frame review sheet is at `docs/demo-final-contact-sheet.jpg`; the full poster frame is at `docs/demo-final-poster.jpg`. The earlier **73-second silent captioned preview** remains at `docs/demo-preview.mp4`. Upload the final cut to X or YouTube for the Superteam demo link; the direct MP4 in the repo is a backup. The cut's frozen snapshot and full shot list are in `DEMO_SCRIPT.md`; on-screen numbers drift with the market.

---

## Why this is not another screener

Most long-tail dashboards rank price, volume or momentum. Those are quotes, not outcomes. Tidepool makes one question the product:

> **If I buy this, can I get out?**

The rework turns that question into a printed object: a black-ink, red-warning broadsheet with giant display type, hard rules, raw tables, verdict stamps, and black **EXIT REDACTED** tags on every thin/trap row. The home page is a scroll-driven argument — **UNEXITABLE** first, then evidence, then method and receipts. The aggression is in the design; the numbers stay sourced and timestamped.

**The argument you can operate:** on the front page, a full-width black “tape” bar sits above a red “door” sliver. Click **Pull the tape** and the volume slides away, leaving only the depth that can actually exit at a 10% move. In the snapshot used for the demo, that is about 76× smaller. It is one interaction, built entirely from the same aggregate fields as the tables.

Every page carries the same grammar: $10k impact, exit ladder at 1/5/10%, depth-per-dollar-of-volume, holder concentration, mint authority, and an exit poster that states the verdict in one sentence. The full ledger exists as evidence, not as the pitch.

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
| `npm test` | 61 deterministic unit tests (exit math, scoring, risk, alerts, cache, store, cards, fixtures) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run warm` | Pre-fetch discovery + top token reports into the disk cache |
| `npm run screenshots` | Re-capture the four `docs/screenshots/*.png` with Playwright (server must be running) |
| `npm run demo:record` | Record the earlier captioned preview to `docs/demo-preview.mp4` (Playwright + ffmpeg) |
| `npm run demo:cinematic` | Record the 1920×1080 clip set for the final cut into `docs/.video/raw` |
| `npm run demo:cards` | Render the kinetic title/chapter/end cards and transparent captions |
| `npm run demo:voice` | Synthesize the voice-over locally (Piper, espeak-ng fallback) |
| `npm run demo:audio` | Build the synthesized bed/SFX and the final mix |
| `npm run demo:edit` | Assemble `docs/demo-final.mp4` with ffmpeg |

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
- **Solscan deep links + QR** on every token page and exit poster, so a reader can verify the mint on-chain.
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
| `mock` | Deterministic synthetic fixtures, prominently labelled in the header, a red page banner and every API response. Used by tests and safe offline demos. Never silently substituted in live mode. |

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
├── src/lib/brief.ts       1200×640 SVG/PNG exit poster (resvg + QR)
├── src/components/tape-door.tsx  the tape/door scroll exhibit
└── src/app/api/*          discover, token, watchlist, alerts, export, brief, health
```

No database, no auth, no paid infrastructure. Local state is a JSON file; on serverless it moves to `/tmp` (see `DEPLOY.md`).

## Testing and verification

```
npm test          # 9 files, 61 tests
npm run typecheck # clean
npm run build     # production build, 12 application routes
```

Live checks used during this rework (Analyst key, 2026-12-06): `/api/discover` 200 with 37 tokens / 160 pool records; `/api/token/<mint>` 200 with pools, OHLCV, holders, mint state and CoinGecko context; `/api/brief/<mint>?format=png` 200 (1200×640 poster); `/api/export?format=csv` and `/api/health` 200. The four README screenshots were captured against the production build in live mode.

## Attribution

- **Data provided by [CoinGecko](https://www.coingecko.com)** — market and DEX data.
- **Powered by [CoinGecko API](https://www.coingecko.com/en/api)** — when a Coingecko API key is configured.
- **On-chain data provided by [GeckoTerminal](https://www.geckoterminal.com)** — keyless mode.
- Onchain reads via the Solana JSON-RPC endpoint; holder labels and indexer risks by RugCheck.

The attribution is rendered in the site footer, on every token report, inside every exit poster, and here. Tidepool is an independent hackathon project, **not affiliated with or endorsed by CoinGecko**.

## What was built during the hackathon (1–15 Dec 2026)

Everything in this repository: product thesis, exit model, scoring and risk engines, data providers, caching, the broadsheet UI and tape/door exhibit, the exit-poster renderer, tests, scripts, screenshots and the recorded preview. No pre-existing codebase was reused; third-party dependencies are listed in `package.json`. The visual rework and its rationale are documented in `REWORK.md`.

## Limitations

- The impact estimate is conservative and pool-level; it does not simulate split routes, concentrated liquidity or MEV.
- Holder data is a timestamped snapshot and may include pool vaults on the RPC path.
- Discovery is a sample of trending/new/top-volume pools, not the entire Solana universe; sample size is printed everywhere.
- Public RPC and keyless endpoints are rate limited; cached values are labelled and never replaced by fixtures.
- Watchlists are local (and ephemeral on serverless). There is no wallet connection, no trading and no custody — by design: this is an analytics and media tool.
