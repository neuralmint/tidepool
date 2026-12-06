#!/usr/bin/env bash
#
# The Tidepool demo cut: trim the recorded beats, add motion + captions,
# concatenate the cards, and mux the synthesized soundtrack.
#
#   npx tsx scripts/record-demo-luna.ts
#   npx tsx scripts/render-demo-cards.ts
#   npx tsx scripts/voiceover.ts
#   npx tsx scripts/build-demo-audio.ts
#   bash scripts/edit-demo.sh
#
# Output: docs/demo-final.mp4 (1920x1080, 30fps, H.264 + AAC)
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

RAW="$ROOT/docs/.video/raw"
CARDS="$ROOT/docs/.video/cards"
OV="$ROOT/docs/.video/overlays"
AUDIO="$ROOT/docs/.video/audio"
EDIT="$ROOT/docs/.video/edit"
OUT="$ROOT/docs/demo-final.mp4"

mkdir -p "$EDIT"

card() {
  local out="$1" dir="$2" seconds="$3" fade="${4:-}"
  local -a vf=("format=yuv420p")
  if [[ -n "$fade" ]]; then
    vf+=("$fade")
  fi
  ffmpeg -y -v error -framerate 30 -i "$CARDS/$dir/f%04d.png" \
    -t "$seconds" -vf "$(IFS=,; echo "${vf[*]}")" -r 30 \
    -c:v libx264 -preset medium -crf 16 -pix_fmt yuv420p -movflags +faststart \
    "$out"
  echo "[edit] $(basename "$out")"
}

# seg <out> <source> <start> <duration> <zoom-per-frame> [caption|in|out ...]
seg() {
  local out="$1" src="$2" start="$3" dur="$4" zoom="$5"
  shift 5
  local -a args=(-y -v error -ss "$start" -t "$dur" -i "$src")
  local filter="[0:v]fps=30,scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,setsar=1,zoompan=z='min(1.20,1+${zoom}*on)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=1920x1080:fps=30,eq=contrast=1.04:saturation=1.02:brightness=-0.005,vignette=PI/8[base]"
  local idx=1
  local prev="base"
  local spec png tin tout fadeout
  for spec in "$@"; do
    IFS='|' read -r png tin tout <<<"$spec"
    args+=(-loop 1 -t "$dur" -i "$OV/$png")
    fadeout="$(awk "BEGIN{print $tout-0.35}")"
    filter+=";[${idx}:v]format=rgba,fade=t=in:st=${tin}:d=0.35:alpha=1,fade=t=out:st=${fadeout}:d=0.35:alpha=1[c${idx}]"
    filter+=";[${prev}][c${idx}]overlay=x=0:y=0:enable='between(t,$tin,$tout)'[v${idx}]"
    prev="v${idx}"
    idx=$((idx + 1))
  done
  ffmpeg "${args[@]}" -filter_complex "$filter" -map "[$prev]" -t "$dur" -r 30 \
    -c:v libx264 -preset medium -crf 17 -pix_fmt yuv420p -movflags +faststart "$out"
  echo "[edit] $(basename "$out")"
}

# Artifact segment: the real 1200x640 poster on a black stage with a red frame.
artifact() {
  local out="$1" seconds="$2" caption="$3" tin="$4" tout="$5"
  local fadeout
  fadeout="$(awk "BEGIN{print $tout-0.35}")"
  ffmpeg -y -v error \
    -loop 1 -t "$seconds" -i "$ROOT/docs/.video/poster.png" \
    -f lavfi -t "$seconds" -i "color=c=0x0c0c0b:s=1920x1080:r=30" \
    -loop 1 -t "$seconds" -i "$OV/$caption" \
    -filter_complex "\
[0:v]scale=1440:768,pad=1456:784:8:8:color=0xd3261a[p];\
[1:v][p]overlay=(W-w)/2:(H-h)/2[composed];\
[composed]zoompan=z='min(1.07,1+0.0004*on)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=1920x1080:fps=30,eq=contrast=1.02:saturation=1.02,vignette=PI/10[v0];\
[2:v]format=rgba,fade=t=in:st=${tin}:d=0.4:alpha=1,fade=t=out:st=${fadeout}:d=0.4:alpha=1[cap];\
[v0][cap]overlay=0:0:enable='between(t,${tin},${tout})'[v]" \
    -map "[v]" -t "$seconds" -r 30 -c:v libx264 -preset medium -crf 17 -pix_fmt yuv420p \
    -movflags +faststart "$out"
  echo "[edit] $(basename "$out")"
}

# 01 — cold open: A QUOTE IS NOT A DOOR.
card "$EDIT/00-title.mp4" title 3.4

# 02 — the broadsheet hero and the live sample.
seg "$EDIT/01-hero.mp4" "$RAW/hero.webm" 3.3 5.5 0.00045

# 03 — the thesis in numbers.
seg "$EDIT/02-stats.mp4" "$RAW/stats.webm" 4.6 5.6 0.0005

# 04 — Exhibit A chapter card.
card "$EDIT/03-chapter.mp4" chapter-tape 1.35

# 05 — pull the tape, hold the door.
seg "$EDIT/04-tape.mp4" "$RAW/tape.webm" 4.4 9.8 0.0004 \
  "cap-tape.png|3.8|9.5" "ratio-bug.png|4.5|9.7"

# 06 — the evidence board and the click into a case file.
seg "$EDIT/05-board.mp4" "$RAW/board.webm" 4.9 5.9 0.0005

# 07 — the verdict.
seg "$EDIT/06-verdict.mp4" "$RAW/token-verdict.webm" 2.8 4.6 0.0004

# 08 — size the exit at $50k.
seg "$EDIT/07-ticket.mp4" "$RAW/token-ticket.webm" 3.0 7.6 0.00045 "cap-ticket.png|3.2|7.2"

# 09 — holders and mint state.
seg "$EDIT/08-risk.mp4" "$RAW/token-risk.webm" 3.1 7.4 0.00035 "cap-risk.png|0.5|7.0"

# 10 — the poster page.
seg "$EDIT/09-poster.mp4" "$RAW/poster.webm" 3.6 5.2 0.0005

# 11 — the artifact, nearly full-frame.
artifact "$EDIT/10-artifact.mp4" 5.0 "cap-poster.png" 0.5 4.7

# 12 — clean end card.
card "$EDIT/11-end.mp4" end 6.2 "fade=t=in:st=0:d=0.35,fade=t=out:st=5.4:d=0.8"

cat > "$EDIT/concat.txt" <<CONCAT_EOF
file '$EDIT/00-title.mp4'
file '$EDIT/01-hero.mp4'
file '$EDIT/02-stats.mp4'
file '$EDIT/03-chapter.mp4'
file '$EDIT/04-tape.mp4'
file '$EDIT/05-board.mp4'
file '$EDIT/06-verdict.mp4'
file '$EDIT/07-ticket.mp4'
file '$EDIT/08-risk.mp4'
file '$EDIT/09-poster.mp4'
file '$EDIT/10-artifact.mp4'
file '$EDIT/11-end.mp4'
CONCAT_EOF

ffmpeg -y -v error -f concat -safe 0 -i "$EDIT/concat.txt" -c copy "$EDIT/video.mp4"
echo "[edit] concatenated video"

ffmpeg -y -v error -i "$EDIT/video.mp4" -i "$AUDIO/mix.wav" \
  -map 0:v:0 -map 1:a:0 -c:v copy -c:a aac -b:a 192k -ar 48000 -shortest \
  -movflags +faststart "$OUT"

ffprobe -v error -show_entries format=duration,size:stream=codec_name,width,height,r_frame_rate,sample_rate,channels \
  -of default=noprint_wrappers=1 "$OUT"
echo "[done] $OUT"
