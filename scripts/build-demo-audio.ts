/**
 * Build the demo soundtrack: a synthesized ambient bed, sparse SFX, and the
 * Piper voice-over placed on the edit timeline. No copyrighted audio.
 *
 *   npx tsx scripts/build-demo-audio.ts
 *
 * Input:  docs/.video/vo/manifest.json
 * Output: docs/.video/audio/{bed,vo,sfx,mix}.wav
 */
import { spawnSync } from "node:child_process";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";

const ROOT = process.cwd();
const WORK = path.join(ROOT, "docs", ".video");
const AUDIO = path.join(WORK, "audio");
const TOTAL = Number(process.env.DEMO_SECONDS ?? 67.57);

interface VoLine {
  id: string;
  file: string;
  start: number;
  duration: number;
}

const WHOOSH_AT = [3.3, 14.4, 15.75, 25.55, 31.45, 43.65, 52.05, 57.25, 62.25];
const CLICK_AT = [19.45, 30.93, 39.02];
const BOOM_AT = [1.0, 21.2, 62.4];
const TICK_AT = [0.55, 0.9, 1.25, 1.6, 1.95];

function run(args: string[]) {
  const result = spawnSync("ffmpeg", ["-y", "-v", "error", ...args], {
    encoding: "utf8",
    maxBuffer: 8 * 1024 * 1024,
  });
  if (result.status !== 0) throw new Error(result.stderr || `ffmpeg failed: ${args.join(" ")}`);
}

async function main() {
  await mkdir(AUDIO, { recursive: true });
  const lines = JSON.parse(await readFile(path.join(WORK, "vo", "manifest.json"), "utf8")) as VoLine[];

  // 1. Ambient bed: brown-noise room tone, a low fifth, and a slow sub pulse.
  run([
    "-f", "lavfi", "-i", `anoisesrc=color=brown:amplitude=0.12:d=${TOTAL + 6}`,
    "-f", "lavfi", "-i", `sine=frequency=55:duration=${TOTAL + 6}`,
    "-f", "lavfi", "-i", `sine=frequency=82.5:duration=${TOTAL + 6}`,
    "-f", "lavfi", "-i", `aevalsrc=0.15*sin(2*PI*50*t)*exp(-7*mod(t\\,1.7)):s=48000:d=${TOTAL + 6}`,
    "-filter_complex",
    [
      "[0:a]highpass=f=26,lowpass=f=250,volume=0.55[n]",
      "[1:a]volume=0.015,tremolo=f=0.1:d=0.4[s1]",
      "[2:a]volume=0.007,tremolo=f=0.12:d=0.45[s2]",
      "[3:a]lowpass=f=120,volume=0.30[hb]",
      `[n][s1][s2][hb]amix=inputs=4:normalize=0,afade=t=in:st=0:d=1.4,afade=t=out:st=${TOTAL - 2.2}:d=2.4[out]`,
    ].join(";"),
    "-map", "[out]", "-ac", "2", "-ar", "48000", path.join(AUDIO, "bed.wav"),
  ]);
  console.log("[audio] bed");

  // 2. SFX one-shots, synthesized from noise and sine tones.
  run([
    "-f", "lavfi", "-i", "anoisesrc=color=pink:amplitude=0.35:d=0.62",
    "-af", "highpass=f=220,lowpass=f=4800,afade=t=in:st=0:d=0.12,afade=t=out:st=0.22:d=0.4,volume=0.55",
    "-ac", "2", "-ar", "48000", path.join(AUDIO, "whoosh.wav"),
  ]);
  run([
    "-f", "lavfi", "-i", "anoisesrc=color=white:amplitude=0.5:d=0.045",
    "-af", "highpass=f=2400,afade=t=out:st=0.006:d=0.039,volume=0.5",
    "-ac", "2", "-ar", "48000", path.join(AUDIO, "click.wav"),
  ]);
  run([
    "-f", "lavfi", "-i", "sine=frequency=54:duration=0.95",
    "-af", "afade=t=out:st=0:d=0.95,lowpass=f=120,volume=0.7",
    "-ac", "2", "-ar", "48000", path.join(AUDIO, "boom.wav"),
  ]);
  run([
    "-f", "lavfi", "-i", "anoisesrc=color=white:amplitude=0.4:d=0.03",
    "-af", "highpass=f=3200,lowpass=f=9000,afade=t=out:st=0.004:d=0.026,volume=0.4",
    "-ac", "2", "-ar", "48000", path.join(AUDIO, "tick.wav"),
  ]);
  console.log("[audio] sfx samples");

  // 3. Voice-over track: each line delayed to its timeline slot.
  const voFilter: string[] = [];
  lines.forEach((line, index) => {
    const delay = Math.round(line.start * 1000);
    voFilter.push(`[${index}:a]adelay=${delay}|${delay}[v${index}]`);
  });
  voFilter.push(
    `${lines.map((_, index) => `[v${index}]`).join("")}amix=inputs=${lines.length}:normalize=0,apad=whole_dur=${TOTAL},atrim=0:${TOTAL},alimiter=limit=0.92[vo]`,
  );
  run([
    ...lines.flatMap((line) => ["-i", line.file]),
    "-filter_complex", voFilter.join(";"),
    "-map", "[vo]", "-t", String(TOTAL), "-ac", "2", "-ar", "48000", path.join(AUDIO, "vo.wav"),
  ]);
  console.log("[audio] voice-over track");

  // 4. SFX track: split one sample per event, delay, and sum.
  const sfxFilter: string[] = [];
  const mixLabels: string[] = [];
  const addEvents = (input: number, name: string, events: number[], gain: number) => {
    sfxFilter.push(`[${input}:a]asplit=${events.length}${events.map((_, i) => `[${name}s${i}]`).join("")}`);
    events.forEach((at, i) => {
      const delay = Math.round(at * 1000);
      sfxFilter.push(`[${name}s${i}]adelay=${delay}|${delay},volume=${gain}[${name}${i}]`);
      mixLabels.push(`[${name}${i}]`);
    });
  };
  addEvents(0, "w", WHOOSH_AT, 0.34);
  addEvents(1, "c", CLICK_AT, 0.55);
  addEvents(2, "b", BOOM_AT, 0.55);
  addEvents(3, "t", TICK_AT, 0.32);
  sfxFilter.push(`${mixLabels.join("")}amix=inputs=${mixLabels.length}:normalize=0,apad=whole_dur=${TOTAL},atrim=0:${TOTAL},alimiter=limit=0.9[sfx]`);
  run([
    "-i", path.join(AUDIO, "whoosh.wav"),
    "-i", path.join(AUDIO, "click.wav"),
    "-i", path.join(AUDIO, "boom.wav"),
    "-i", path.join(AUDIO, "tick.wav"),
    "-filter_complex", sfxFilter.join(";"),
    "-map", "[sfx]", "-t", String(TOTAL), "-ac", "2", "-ar", "48000", path.join(AUDIO, "sfx.wav"),
  ]);
  console.log("[audio] sfx track");

  // 5. Duck the bed under the voice, mix, and normalize for web playback.
  run([
    "-i", path.join(AUDIO, "bed.wav"),
    "-i", path.join(AUDIO, "vo.wav"),
    "-i", path.join(AUDIO, "sfx.wav"),
    "-filter_complex",
    [
      "[0:a]volume=0.62[bed]",
      `[1:a]volume=1.0,apad=whole_dur=${TOTAL},asplit=2[vo][key]`,
      "[bed][key]sidechaincompress=threshold=0.05:ratio=3.2:attack=25:release=380[bedduck]",
      "[2:a]volume=0.75[sfx]",
      "[bedduck][vo][sfx]amix=inputs=3:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11,alimiter=limit=0.95[out]",
    ].join(";"),
    "-map", "[out]", "-t", String(TOTAL), "-ac", "2", "-ar", "48000",
    path.join(AUDIO, "mix.wav"),
  ]);

  const probe = spawnSync(
    "ffmpeg",
    ["-hide_banner", "-i", path.join(AUDIO, "mix.wav"), "-af", "volumedetect", "-f", "null", "-"],
    { encoding: "utf8" },
  );
  const stats = (probe.stderr ?? "")
    .split("\n")
    .filter((line) => line.includes("mean_volume") || line.includes("max_volume"))
    .join(" · ");
  console.log(`[audio] mix ${TOTAL}s — ${stats}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
