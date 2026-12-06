# Demo delivery report

## Output

| Field | Value |
| --- | --- |
| Primary video | `docs/demo-final.mp4` |
| Contact sheet | `docs/demo-final-contact-sheet.jpg` (14 frames) |
| Poster review frame | `docs/demo-final-poster.jpg` (full 1200×640 artifact) |
| Duration | **67.54 s** |
| Resolution | **1920×1080** |
| Frame rate | **30 fps** (CFR) |
| Video codec | H.264 High, yuv420p, ~4.7 Mb/s |
| Audio | **Yes** — AAC 192 kb/s, 48 kHz stereo |
| Size | 46.2 MB |

## Beats

1. **0:00–0:03.4 — Cold open.** Kinetic `A QUOTE IS NOT A DOOR.` title card.
2. **0:03.4–0:08.9 — Front page.** Real `UNEXITABLE.` hero, live stat strip, sample line.
3. **0:08.9–0:14.5 — Thesis in numbers.** 9.4% median, 46% over 10%, 1.3¢ per $1, $27.9M thin volume.
4. **0:14.5–0:15.9 — Exhibit A card.** `THE TAPE IS NOT THE DOOR.`
5. **0:15.9–0:25.7 — Tape/door.** Real click on **Pull the tape** at ~0:19.3; hold the reveal; 76× annotation and 1.3¢ note.
6. **0:25.7–0:31.6 — Evidence board.** 16 thin/trap tokens, PUMP $13.9M tape, 12.1% $10k exit; click into the case file.
7. **0:31.6–0:36.2 — Case file.** THIN, score 0/100, 12.1% impact, top-10 92.2%, exit depth $8.1K.
8. **0:36.2–0:43.8 — Size the exit.** Click **$50k**; 12.1% → **40.7%**.
9. **0:43.8–0:51.2 — Holders / risk.** Largest wallet 84.8%, top 10 92.2%, one pool, mint authority revoked.
10. **0:51.2–0:56.4 — Poster page.** Real `/card/<mint>` page and the 1200×640 artifact.
11. **0:56.4–0:61.4 — Artifact.** Near-full-frame poster on black; caveat and Solscan QR legible.
12. **0:61.4–0:67.5 — End card.** TIDEPOOL, `A quote is not a door.`, live URL, repo, QR.

## What was replaced

The previous `docs/demo-preview.mp4` was a 73 s, 1280×720 silent screen recording with static lower-third captions. The new cut is a separate 1920×1080, 30 fps, 67 s film: cold open, chapter card, real clicks, slow push-ins, cursor overlays, sparse editorial captions, synthesized voice-over and score, and a clean end card. The old preview is kept as an archive; it is no longer the submission video.

## Data

- **Live mode**, not mock. A single frozen live snapshot (2026-12-06 18:29 UTC) is served to every page/clip by a second `next start` on a copied cache.
- Sample: **35 tokens · 160 pool records**; median $10k impact **9.4%**; **46%** over 10%; **$110.0M** 24h tape vs **$1.4M** exit depth → **76×**, **1.3¢** per $1.
- Case file: **PUMP**, Thin, 0/100, $10k 12.1%, $50k 40.7%, top-10 92.2%, largest wallet 84.8%, exit depth $8.1K.
- The board row rounds PUMP tape to **$13.9M**; the token page, poster and voice-over use **$13.8M / “nearly fourteen million”**. This is the app’s own display rounding between pool and token records.

## Verification

- `ffprobe` confirms 67.54 s, 1920×1080, 30/1 fps, h264 + aac 48 kHz stereo.
- 14-frame contact sheet inspected; no blank, loading, error or mock-labelled frames.
- Full-resolution checks: title/end cards, the 76× reveal, $50k 40.7% ticket, holder concentration, poster page, and full artifact with **caveat + QR**.
- Audio: no silence >1.2 s at −45 dB; true peak −1.8 dBFS; loudness-normalized near −16 LUFS.
- All numbers in captions and VO are read from `docs/.video/markers.json` at render time; the poster PNG was regenerated from the frozen snapshot after an initial drift.

## Limitations

- The voice is local Piper TTS (robotic-adjacent by design), backed by a synthesized ambient bed; no human narration or licensed music.
- The poster page shot crops the top download buttons; the full artifact is shown in the next beat.
- Live data drifts between recordings; rerunning the pipeline produces a new snapshot and new on-screen numbers.
- Intermediates live in `docs/.video/` (raw clips, cards, audio, edit) and can be deleted after the final files are kept.

## Reproduce

`scripts/record-demo-luna.ts` → `scripts/render-demo-cards.ts` → `scripts/voiceover.ts` → `scripts/build-demo-audio.ts` → `bash scripts/edit-demo.sh`. Full details are in `DEMO_SCRIPT.md`.
