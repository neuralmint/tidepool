# Demo script — 3 minutes (2:45 target)

**Format:** screen recording with voice-over. 1280×720 or 1440×900, browser at 100% zoom, no bookmarks bar.
**Live URL or local:** `http://localhost:3000` (run `npm run dev`), or the deployed URL.
**Before recording:** `npm run warm` to populate the cache; open `/api/health` once and confirm `"keyPlan": "pro"` / `dexHost: "pro-api.coingecko.com"` (or that keyless mode is intentional). Close other tabs. Do not show `.env.local`.

> If the public APIs are rate limited during recording, do not fake it: switch to `TIDEPOOL_MODE=mock`, restart, and say on camera that this is the labelled offline fixture mode. The live numbers used below are from the 2026-12-06 snapshot; re-read them from the hero on the day.

---

## 0:00–0:20 — Hook (home, top of page)

> The repo's `docs/demo-preview.mp4` is a **silent** preview (1:06). The submission video must be narrated and ≤3:00; record the flow below with voice-over.

**On screen:** the hero: “A $10,000 exit costs **~10%** on the median long-tail Solana token.” (Read the live value on the day; it moves.)

**Narration:**
“Everybody screens crypto by price. Nobody screens by the only number that matters when you want to leave. This is Tidepool. We took 160 live Solana pools, and asked one question: what does it actually cost to sell ten thousand dollars?”

**Action:** none; let the hero and the four stat cards sit. Point at the second card: “About half of these tokens move more than 10% on a $10k sell.”

## 0:20–0:45 — The thesis (scroll to “The mirage board”)

**Action:** scroll to **01 · The mirage board**.

**Narration:**
“Here's the uncomfortable part. The top row did sixteen million dollars of volume in 24 hours on under two hundred thousand dollars of pool depth. One ten-thousand-dollar sell moves it ten percent. The tape is real — the exit is not. Across the whole sample, the volume is running about ninety-five times the depth that could actually absorb it.”

**Action:** hover the first two rows; point at the “Depth / volume” column (0.1¢ per $1).

## 0:45–1:35 — One token, end to end (click QRL or the first row)

**Action:** open the pinned trap token directly if it is not on screen: `/token/38M2z4UCfZEkUHFzD48vhKQhFhNyRGto8pZbLjNipump` (JIMMY). Read the verdict and number on screen.

**Narration:**
“Every token gets an exit report, not a price chart with extra steps. Verdict first: exit trap. A ten-thousand-dollar sell moves this market by roughly forty percent. Exit score under twenty-five.”

**Action:** scroll slowly past the verdict card and the 48-hour chart.

**Narration:**
“The score is explainable: exit depth, how much volume the depth can absorb, holder distribution, pool spread and trade flow — then risk penalties. No black box.”

**Action:** in the right rail, click **$50k** in “Size the exit”.

**Narration:**
“This is the part I want people to feel. Bump the exit to fifty thousand dollars and the estimated impact goes past seventy percent. That is not a trading cost, that is a different market.”

**Action:** scroll to **Risk flags** and **Holder concentration**.

**Narration:**
“Underneath: top-10 holders, mint authority read directly from the Solana mint account, LP lock state, and the flags that fired. Each one says where it came from.”

## 1:35–2:00 — The share card (click “Open exit card →” or go to `/card/<mint>`)

**Action:** click **Open exit card →** on the token page. Let the card render.

**Narration:**
“The output is designed to travel. A 1200-by-640 card with the verdict, the ten-k impact, exit depth, holder concentration and a Solscan QR — generated server-side from the exact same numbers, caveat printed on the image. PNG, SVG and JSON.”

**Action:** click **PNG ↓** once to show the raw file.

## 2:00–2:25 — Watchlist and alerts (go to `/watchlist`)

**Action:** click **Watchlist** in the header. (If empty: from the board, click Watch on two tokens first.)

**Narration:**
“Watchlisting captures the exit baseline — price, depth, volume, risk — at that moment. A scan compares the live snapshot to the baseline and alerts on liquidity drains, volume spikes, pumps and dumps, with a cooldown so a bleed doesn't flood the feed. And yes — no thresholds crossed in this window. It doesn't cry wolf. Export is CSV or JSON.”

**Action:** click **Scan watchlist now**; let the result line appear. If no threshold is crossed, say so — the engine only fires on real movement.

## 2:25–2:45 — Method and close (`/method`, then back to home)

**Action:** click **Method**, then scroll one screen.

**Narration:**
“One model, stated up front: impact equals size over depth-over-two plus size. It's an estimate, not a quote, and the limitations are on the page. CoinGecko supplies the onchain and market data; Solana supplies the mint state and holder reads.”

**Action:** back to home. End on the hero.

**Narration:**
“Tidepool. The exit is the insight.”

---

## Shot list (for editing)

| Time | Screen | Action |
| --- | --- | --- |
| 0:00 | `/` | Hold hero + stats |
| 0:20 | `/#mirage` | Scroll, hover rows |
| 0:45 | `/token/<first mirage mint>` | Click row, scroll verdict + chart |
| 1:05 | token right rail | Click `$50k` preset |
| 1:20 | token lower | Scroll risk flags + holders |
| 1:35 | `/card/<mint>` | Show card, download PNG |
| 2:00 | `/watchlist` | Scan, show rules + export |
| 2:25 | `/method` | Scroll model + limitations |
| 2:40 | `/` | End card |

## Do / don't

- **Do** read the sample size and timestamp on screen (“n=37 tokens · 160 pool records · data 15:49 UTC”).
- **Do** say “estimate, not a quote”.
- **Don't** claim partnership or endorsement by CoinGecko.
- **Don't** show `.env.local`, API keys, or terminal history containing keys.
- **Don't** present mock fixtures as live data; say “mock mode” if used.
