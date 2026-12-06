# Submission — Coingecko Long Tail, Analytics, Data & Media track

Deadline **2026-12-15 23:59:59 UTC**. Do not submit before the repo and video links are public and tested in an incognito window.

## The insight (the headline judges should remember)

> **A quote is not a door.** Roughly half of long-tail Solana tokens cannot absorb a $10,000 sell without double-digit slippage, and the tape runs roughly 76× the exit depth behind it.

Snapshot **2026-12-06 18:29 UTC** (the demo cut's frozen snapshot; live values drift): 160 Solana pool records → **35 scored tokens**; median $10k sell impact **9.4%**; **46%** of tokens above 10% impact; combined 24h volume **$110.0M** against **$1.4M** of 10%-impact exit depth → **1.3¢ of exit depth per $1 traded (~76×)**. An earlier 16-token validation the same day measured **11.8% / 56.2% / 1.2¢**. The live app prints current values and timestamps.

Illustrative rows from an earlier live sample that day: QRL — $177.5k depth, $16.9M volume, 10.1% $10k slippage; BLEP — $16.1k depth, 55.4% slippage; MEMESTONK — $127.8k depth, 13.5% slippage.

## What makes it original (design + media)

Tidepool is not a generic screener with a dark dashboard. It is a **black-ink, red-warning broadsheet**: giant display type, hard rules, raw tables, verdict stamps, and a redaction motif over markets that cannot exit. The home page is a scroll-driven argument — **UNEXITABLE** first, then the evidence, then the arithmetic and receipts. The only interactive flourish is the argument itself: the **tape/door exhibit**, where pulling a full-width black volume bar away reveals the red sliver of depth that can actually exit. The media artifact is a **protest poster** (1200×640 PNG/SVG), not a dashboard card: verdict, the $10k number, exit depth and a Solscan QR, with the caveat printed on the image. The aggression is in the design; every number is sourced, timestamped and flushed through the same tested exit math.

Tidepool makes exitability the product: the $10k exit test, an exit ladder, depth-per-dollar-of-volume, holder concentration, mint authority and a shareable poster that states the verdict in one sentence.

## Form answers

### 1. Live app or demo link
`https://tidepool-pearl.vercel.app` — deploy with `DEPLOY.md` (`vercel.json` included; set `COINGECKO_API_KEY` server-side). Fallback if no deploy: the demo video plus repo (§3 + §4).

### 2. Public GitHub repository
`https://github.com/neuralmint/tidepool` — public, contains `README.md`, `DEMO_SCRIPT.md`, `REWORK.md`, `.env.example` (placeholders only), 4 product screenshots in `docs/screenshots/`, the 67-second cut `docs/demo-final.mp4`, its contact sheet, and the earlier `docs/demo-preview.mp4`.

### 3. Demo video (≤3 minutes, public)
`<YOUTUBE_LOOM_OR_X_URL>` — upload `docs/demo-final.mp4` (67-second cinematic cut, 1920×1080, synthesized voice-over and score) to X or YouTube, then paste the public post/video URL. The listing requires YouTube, Loom or X. Direct-file backup: `https://github.com/neuralmint/tidepool/raw/main/docs/demo-final.mp4`; use only if the form accepts direct MP4 links. The earlier 73-second silent captioned preview remains at `docs/demo-preview.mp4`.

### 4. Project name and one-line pitch
**Tidepool — The Exit Ledger** — *A quote is not a door: the $10,000 exit test for Solana's long tail, printed as a protest broadsheet.*

### 5. What role does CoinGecko API play in your project?
CoinGecko is the data backbone and the source of the insight:

- **CoinGecko Onchain API** (`/api/v3/onchain/networks/solana/...`) supplies the entire pool universe — trending, newest and top-volume pools — plus token metadata, per-token pool maps, 24h volume, trade counts, USD reserves and 48h OHLCV. These reserves are what the $10k exit model runs on.
- **CoinGecko Markets API** (`/api/v3/coins/markets`) enriches every long-tail token that has a listing with market-cap rank, aggregate volume, ATH distance and a reference price, so the app can show the DEX print against the cross-market print.
- Analyst/Pro key mode uses `pro-api.coingecko.com/api/v3` with `x-cg-pro-api-key`; without a key the app falls back to the keyless GeckoTerminal public DEX API and CoinGecko's public markets endpoint. All calls are rate-gated, retried and cached with stale-while-revalidate, so a limit degrades to a labelled snapshot instead of fabricated data.
- Every screen, the footer, each exit poster and the README carry the required attribution: “Data provided by CoinGecko”, plus “Powered by CoinGecko API” (keyed) or “On-chain data provided by GeckoTerminal” (keyless).

### 6. How does your project use Solana?
- Reads SPL mint accounts over Solana JSON-RPC (`getAccountInfo` with `jsonParsed`) for **mint authority, freeze authority, decimals and supply** — the on-chain facts behind dilution and freeze risk, shown on every token page and fed into the risk engine.
- Reads **`getTokenLargestAccounts`** for a top-20 holder distribution when the indexer view is unavailable, and merges **RugCheck**'s labelled Solana holder/LP data when it is.
- Computes the core metric from **Solana AMM pools** (Raydium, Orca, PumpSwap, Meteora…) using their real USD reserves: the estimated price impact of a $10,000 sell and the largest exit that stays inside 1/5/10%.
- Links every mint to Solscan (including a QR on the exit poster) for on-chain verification.
- No wallet connection, custody or trading: the Solana use is on-chain data and risk, not payments.

### 7. Team members' X handles
`@nmint727` — human entrant handle.

### 8. Optional: feedback on building with CoinGecko API
Genuine notes from the build: the Analyst plan's `/onchain` data is excellent and the response shapes match GeckoTerminal, which made a clean keyed/keyless provider possible. Two friction points: (a) the public/keyless tiers are tight enough that a dashboard must ship caching and stale labelling on day one; (b) the docs could state per-plan `/onchain` rate limits more explicitly — we discovered the practical ceiling by probing. A first-class “pool depth / exitability” field would save everyone re-deriving constant-product depth from reserves.

## Pre-submission checklist (human)

- [ ] Public GitHub repo created and pushed; **no `.env.local`**, no key in any tracked file (`git grep -i "cg-"` should only match docs placeholders).
- [ ] `npm install && npm test && npm run typecheck && npm run build` pass from a clean clone.
- [ ] 4 screenshots present in `docs/screenshots/` and visible in the README on GitHub.
- [ ] Optional deploy done per `DEPLOY.md`; `/api/health` shows `keyPlan: "pro"` and the live page renders.
- [ ] Narrated video recorded (≤3:00), uploaded public, link opens in incognito.
- [ ] Replace every `<PLACEHOLDER>` in this file and the X handle.
- [ ] Submit on Superteam before **2026-12-15 23:59:59 UTC**; keep the repo public through judging (announcement 2026-12-22).
- [ ] Do not claim CoinGecko partnership or endorsement anywhere.

## Assets in the repo

| Asset | Path |
| --- | --- |
| Screenshots | `docs/screenshots/` — 4: `home.png`, `mirage-board.png`, `token-report.png`, `share-card.png` |
| Final demo cut | `docs/demo-final.mp4` — 67 s, 1920×1080, 30 fps, H.264/AAC |
| Demo contact sheet | `docs/demo-final-contact-sheet.jpg` |
| Poster frame | `docs/demo-final-poster.jpg` — full 1200×640 artifact with caveat and QR |
| Earlier silent preview | `docs/demo-preview.mp4` — 73 s captioned walkthrough |
| Narration / shot list | `DEMO_SCRIPT.md` |
| Rework rationale | `REWORK.md` |
| Deploy guide | `DEPLOY.md` |
| Method & limitations | in-app `/method`, plus `README.md` and `docs/architecture.md` |
