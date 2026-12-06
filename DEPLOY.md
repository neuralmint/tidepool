# Deploying Tidepool (Vercel)

Tidepool is a standard Next.js 15 app. It runs with no key (keyless GeckoTerminal
+ CoinGecko public endpoints) and with a Coingecko Analyst/Pro key (official
`/onchain` endpoints, much higher limits).

## One-time deploy

1. Push this repository to a **public** GitHub repo (the `.env.local` file is
   gitignored and must never be committed).
2. In Vercel: **Add New → Project → Import** the repo. Framework preset is
   detected as Next.js; keep the default build command (`npm run build`).
3. Add environment variables (Project → Settings → Environment Variables):

   | Name | Value | Required |
   | --- | --- | --- |
   | `COINGECKO_API_KEY` | your Coingecko Analyst/Pro key | recommended |
   | `COINGECKO_PLAN` | `pro` (auto-detected from the `CG-` prefix) | optional |
   | `TIDEPOOL_MODE` | `live` | optional (default) |
   | `SOLANA_RPC_URL` | a private Solana RPC | optional |
   | `TIDEPOOL_MIN_LIQUIDITY` | `15000` | optional |
   | `TIDEPOOL_MAX_MCAP` | `150000000` | optional |

   The key is read **server-side only**; it is never exposed as
   `NEXT_PUBLIC_*` and never sent to the browser.
4. Deploy, then open `/api/health`. You should see
   `"dexSource": "CoinGecko Onchain API (Pro)"` and
   `"keyPlan": "pro"`.

## Serverless behaviour

- The disk cache and the watchlist store live under `/tmp/tidepool` on Vercel,
  because the project directory is read-only. Both fall back to per-instance
  memory if even `/tmp` is unavailable.
- Consequences: the upstream cache is **per warm instance**, so cold starts hit
  the API directly (the Analyst plan's 500 RPM is ample). The watchlist and alert
  history are **ephemeral on serverless** — fine for a judging session, but run
  locally if you need durable watchlists.
- `@resvg/resvg-js` ships a Linux x64 native binary; the exit-card route declares
  a 30s max duration in `vercel.json`.

## Without a deploy

`npm install && npm run dev` is the reference environment and is what the demo
video uses. A repo link plus the video satisfies the submission fallback; the
live URL is strictly stronger and is the recommended path.

## Mock mode on a host

Set `TIDEPOOL_MODE=mock` to serve the deterministic fixture set (clearly labelled
in the UI). Useful for a link that must never depend on upstream availability —
but the submission's primary story should use live data.
