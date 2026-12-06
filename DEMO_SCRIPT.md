# Demo script — 3 minutes (2:45 target)

**Format:** screen recording with voice-over. 1280×720 or 1440×900, browser at 100% zoom, no bookmarks bar.
**Live URL or local:** `http://localhost:3000` (run `npm run dev`), or the deployed URL.
**Before recording:** `npm run warm` to populate the cache; open `/api/health` once and confirm `"keyPlan": "pro"` / `dexHost: "pro-api.coingecko.com"` (or that keyless mode is intentional). Close other tabs. Do not show `.env.local`.

> If the public APIs are rate limited during recording, do not fake it: switch to `TIDEPOOL_MODE=mock`, restart, and say on camera that this is the labelled offline fixture mode. The live numbers below are from the 2026-12-06 snapshot; re-read them from the hero on the day. The app prints its sample size and timestamp.

---

## 0:00–0:25 — The provocation (home, top of page)

**On screen:** the masthead and the giant **UNEXITABLE.** headline. Let it sit; do not scroll immediately.

**Narration:**
“Everybody screens crypto by price. Nobody screens by the only number that matters when you want to leave. This is Tidepool — the Exit Ledger. We took 160 live Solana pools and asked one question: what does it actually cost to sell ten thousand dollars?”

**Action:** point at the hero sentence, then the stat strip: median $10k impact **9.5%**, **46%** of tokens above 10% impact, **1.1¢** of exit depth per dollar traded.

## 0:25–0:55 — Pull the tape (the tape/door exhibit)

**Action:** scroll one screen to **EXHIBIT A · THE TAPE AND THE DOOR**. Hover the full-width black tape bar. Then click **PULL THE TAPE** and let the black bar slide away.

**Narration:**
“Here is the whole argument in one interaction. The black bar is the 24-hour tape: one hundred and forty-six million dollars traded. The red sliver underneath is the depth that could actually leave at a ten percent move: one and a half million. Pull the tape — the volume disappears, and the door is all that was ever there. The tape is ninety-five times the exit.”

**Action:** pause on the red **95×** ratio and the line “1.1¢ of exit depth per $1 traded.”

## 0:55–1:40 — One token, end to end (open the evidence board, then a case file)

**Action:** scroll to **02 · THE EVIDENCE**. Hover the top two rows; point at the black **EXIT REDACTED** tags and the **Door / tape** column (the red sliver and the cents-per-dollar label). Click the first token.

**Narration:**
“The evidence board ranks the tokens that printed the most tape while a ten-thousand-dollar sell moves them by double digits. The tape is real. The exit is the missing part.”

**Action:** on the token page, read the verdict and the number on screen. Scroll slowly past the black verdict card and the 48-hour chart.

**Narration:**
“Every token gets a case file, not a price chart with extra steps. Verdict first: exit trap. A ten-thousand-dollar sell moves this market by roughly thirty-five percent. Exit score: twenty-nine out of one hundred.”

**Action:** in the right rail, click the **$50k** preset in **SIZE THE EXIT**.

**Narration:**
“This is the part I want people to feel. Bump the exit to fifty thousand dollars and the estimated impact goes past seventy percent. That is not a trading cost — that is a different market.”

**Action:** scroll to **RISK FLAGS** and **HOLDER CONCENTRATION**.

**Narration:**
“Underneath: top-10 holders, mint authority read directly from the Solana mint account, LP lock state, and the flags that fired. Each one says where it came from.”

## 1:40–2:05 — The poster

**Action:** click **OPEN THE POSTER →** (or go to `/card/<mint>`). Let the 1200×640 poster render on the black stage.

**Narration:**
“The output is designed to travel. Not a dashboard card — a protest poster. The verdict, the ten-k impact, exit depth, holder concentration and a Solscan QR, generated server-side from the exact same numbers. The caveat is printed on the image. PNG, SVG and JSON.”

**Action:** click **Download PNG** once to show the raw file, then return.

## 2:05–2:30 — Watchlist and alerts

**Action:** click **Watchlist** in the header. (If empty: from the ledger, click Watch on two tokens first.)

**Narration:**
“Watchlisting captures the exit baseline — price, depth, volume, risk — at that moment. A scan compares the live snapshot to the baseline and alerts on liquidity drains, volume spikes, pumps and dumps, with a cooldown so a bleed doesn't flood the feed. And yes — no thresholds crossed in this window. It doesn't cry wolf. Export is CSV or JSON.”

**Action:** click **Scan the watchlist**; let the result line appear. If no threshold is crossed, say so.

## 2:30–2:50 — Method and close (`/method`, then back to home)

**Action:** click **Method**, then scroll one screen.

**Narration:**
“One model, stated up front: impact equals size over depth-over-two plus size. It's an estimate, not a quote, and the limitations are on the page. CoinGecko supplies the onchain and market data; Solana supplies the mint state and holder reads.”

**Action:** back to home. End on **UNEXITABLE.**

**Narration:**
“Tidepool. A quote is not a door.”

---

## Shot list (for editing)

| Time | Screen | Action |
| --- | --- | --- |
| 0:00 | `/` | Hold hero + stat strip |
| 0:25 | `/#the-door` | Click **Pull the tape**, hold the 95× ratio |
| 0:55 | `/#mirage` | Hover evidence rows, point at Door / tape |
| 1:10 | `/token/<first mirage mint>` | Scroll verdict card + chart |
| 1:25 | token right rail | Click `$50k` preset |
| 1:35 | token lower | Scroll risk flags + holders |
| 1:40 | `/card/<mint>` | Show poster, download PNG |
| 2:05 | `/watchlist` | Scan, show rules + export |
| 2:30 | `/method` | Scroll model + limitations |
| 2:45 | `/` | End on **UNEXITABLE.** |

## Do / don't

- **Do** read the sample size and timestamp on screen (“n=37 tokens · 160 pool records · data 16:37 UTC”).
- **Do** say “estimate, not a quote” and “a quote is not a door.”
- **Don't** claim partnership or endorsement by CoinGecko.
- **Don't** show `.env.local`, API keys, or terminal history containing keys.
- **Don't** present mock fixtures as live data; say “mock mode” if used. Mock mode is labelled by a red banner, a red masthead stamp and a red poster provenance line.
- **Screenshots for the README:** `docs/screenshots/home.png` (hero + tape/door), `mirage-board.png` (evidence), `token-report.png` (case file), `share-card.png` (raw poster).
