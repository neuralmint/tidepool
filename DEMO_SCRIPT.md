# Demo script — the 67-second cut

**Output:** `docs/demo-final.mp4` — 1920×1080, 30 fps, H.264/AAC, ~67.5 s, with a synthesized voice-over and score.
**Review assets:** `docs/demo-final-contact-sheet.jpg`, `docs/demo-final-poster.jpg`.
**Previous cut:** `docs/demo-preview.mp4` (73 s, silent lower-third captions) is kept as the earlier preview.

This is the final cut, not a caption pass. It opens cold, uses real product interactions, holds on the result of each action, and ends on a clean share card.

## Snapshot used for this cut

Real live providers, frozen once so every page in the video shows the same numbers. Snapshot printed on screen: **2026-12-06 18:29 UTC**.

| Figure | Value |
| --- | --- |
| Sample | **35 scored tokens · 160 pool records** |
| Median $10k sell impact | **9.4%** |
| Tokens moving >10% on a $10k sell | **46%** |
| Combined 24h tape | **$110.0M** |
| Exit depth at −10% | **$1.4M** |
| Tape / door | **76×** |
| Exit depth per $1 traded | **1.3¢** |
| Volume sitting in thin/trap markets | **$27.9M** across 16 tokens |
| Case file | **PUMP** — Thin, score **0/100** |
| PUMP 24h tape | **$13.8M** (board row rounds to $13.9M) |
| PUMP $10k sell | **12.1%** |
| PUMP exit depth at −10% | **$8.1K** |
| PUMP $50k sell | **40.7%** |
| Holders | top 10 **92.2%**, largest wallet **84.8%** |
| Mint state | mint authority revoked; one pool; LP not locked |

Values move with the market. The app prints its sample size and timestamp on every page; the frozen demo snapshot is labelled only by that timestamp, never as mock data. This cut used **live mode**, not the labelled mock fixture set.

## Timeline

| Time | Beat | What is actually on screen | Voice-over |
| --- | --- | --- | --- |
| 0:00–0:03.4 | Cold open | Black stage, red rule, kinetic type: **A QUOTE IS NOT A DOOR.** | “Every crypto dashboard shows you the price. Almost none show you the door.” |
| 0:03.4–0:08.9 | The front page | **UNEXITABLE.** hero, live stat strip, sample line, tape/door tease | “This is Tidepool. Thirty-five Solana tokens. One question: what does it cost to sell ten thousand dollars?” |
| 0:08.9–0:14.5 | The thesis in numbers | 9.4% median, 46% over 10%, 1.3¢ per $1, $27.9M of thin volume; the tape exhibit enters below | “The median moves nine point four percent. Nearly half move more.” |
| 0:14.5–0:15.9 | Exhibit A card | **THE TAPE IS NOT THE DOOR.** | “The tape is not the door.” |
| 0:15.9–0:25.7 | Pull the tape | Slow push-in on **EXHIBIT A · THE TAPE AND THE DOOR**; real click on **Pull the tape** at ~0:19.3; hold the reveal; **76×** annotation and 1.3¢ note | “Pull the tape.” / “Seventy-six times more tape than door. A quote is not a door.” |
| 0:25.7–0:31.6 | The evidence board | **BIG TAPE. NO DOOR.** table: 16 thin/trap tokens, PUMP $13.9M tape, 12.1% $10k exit; cursor hovers row 01 and opens the case file | “The evidence board ranks big tape with no exit. This one printed nearly fourteen million dollars; a ten-thousand-dollar sell moves it twelve point one percent. Score: zero.” |
| 0:31.6–0:36.2 | The case file | PUMP verdict **THIN**, score **0/100**, 12.1% impact, top-10 **92.2%**, exit depth **$8.1K**, one pool, “size the exit” rail | (continuous) |
| 0:36.2–0:43.8 | Size the exit | Real click on the **$50k** preset; the estimate jumps **12.1% → 40.7%**; the $10k → $50k annotation lands after the click | “At fifty thousand dollars, the impact jumps to forty point seven percent. That is not a trading cost. That is a different market.” |
| 0:43.8–0:51.2 | Holders and risk | **HOLDER CONCENTRATION** chart and table: one wallet **84.8%**, top 10 **92.2%**; mint authority revoked, LP unlocked, one pool; caption **ONE WALLET HOLDS 84.8%** | “Top ten wallets hold ninety-two point two percent. Eight thousand ninety dollars of exit depth. The door is not there.” |
| 0:51.2–0:56.4 | The poster page | The real `/card/<mint>` page: **THE POSTER.**, the 1200×640 artifact, caveat and Solscan QR inside the image | “Every case file ships as a protest poster. Verdict, number, caveat, QR. Made to travel.” |
| 0:56.4–0:61.4 | The artifact | The actual 1200×640 PNG on a near-full-frame black stage with a red frame; caveat and QR legible; **MADE TO TRAVEL.** | (continuous) |
| 0:61.4–0:67.5 | End card | **TIDEPOOL** / *A quote is not a door.* / `tidepool-pearl.vercel.app` / `github.com/neuralmint/tidepool` / QR to the live ledger | “Tidepool. A quote is not a door.” |

## Voice-over and sound

- **Voice:** local Piper TTS (`en_US-ryan-high`), 10 spoken lines + one chapter line, processed with EQ/compression and placed on the timeline. If Piper is missing, `scripts/voiceover.ts` falls back to `espeak-ng`; it never fetches a cloud voice.
- **Score:** synthesized in ffmpeg/Node — a low brown-noise room tone, a 55 Hz drone with a slow sub pulse, and sparse whooshes/ticks/booms at the cuts. No copyrighted music or samples.
- **Mix:** bed ducked under the voice, loudness-normalized for web (≈ −16 LUFS integrated, −1.1 dBFS true peak); AAC 192 kbps, 48 kHz stereo.

## How to reproduce

```bash
# 1. live server used to warm providers (the demo server freezes a snapshot)
npm run start -- -p 3204

# 2. record the nine clips + markers at 1920×1080
npx tsx scripts/record-demo-luna.ts

# 3. render the kinetic title/chapter/end cards and transparent captions
npx tsx scripts/render-demo-cards.ts

# 4. synthesize the voice-over, then the bed/SFX and final mix
npx tsx scripts/voiceover.ts
npx tsx scripts/build-demo-audio.ts

# 5. trim, push in, composite captions, concat, mux
bash scripts/edit-demo.sh
```

The recorder copies the warm cache, extends its TTLs, and starts a second `next start` on the copy. That is why the board, token page and poster all show the same snapshot instead of numbers drifting between clips. Re-record a single clip without touching the rest:

```bash
npx tsx scripts/record-demo-luna.ts --reuse --clips=poster
```

## Craft notes

- **Format:** 1920×1080, 30 fps, H.264 High, yuv420p, AAC stereo. Source clips are Playwright VP8 at 25 fps; the edit conforms to 30 fps.
- **Zoom:** every page is recorded with the browser UI at 125% so a $10k impact, a ratio and a holder percentage read at phone size. The edit adds slow 1.05–1.10× push-ins and single 0.4× vignette/grade.
- **Motion:** hard cuts on the beat, one 1.35 s chapter card, title/end cards animated frame-by-frame at 30 fps in Playwright. No static full-screen hold longer than ~4 s.
- **Captions:** transparent 1920×1080 PNGs with 0.35 s alpha fades, placed only where they add information: the tape thesis, the $50k jump, the holder concentration, and the poster. The stat strip, evidence table and verdict card are left uncaptioned so the product’s own typography does the work.
- **Data honesty:** the poster keeps its printed caveat and QR; the case file keeps its score and sources; the video never shows the mock-mode banner.

## Verification (last render)

- `ffprobe`: 1920×1080, 30/1 fps, h264 + aac, 48 kHz stereo, 67.54 s, ~46 MB.
- 14-frame contact sheet at `docs/demo-final-contact-sheet.jpg`; no blank, loading, error or mock-labelled frames. Chapter/card text, the 76× reveal, the 40.7% ticket and the poster caveat/QR were inspected at full resolution.
- Audio: no silence gap longer than 1.2 s at −45 dB; true peak −1.8 dBFS.

## Archive

The earlier 73-second silent captioned preview remains at `docs/demo-preview.mp4`. It is a different, slower cut (1280×720, lower-third captions, no audio); the new film supersedes it for the submission link.
