/**
 * Synthesize the demo voice-over from the frozen snapshot numbers.
 *
 * Local, offline TTS only: Piper when a voice is available, espeak-ng
 * otherwise. Every line is processed lightly (EQ + compression) and written
 * with its intended timeline placement for the ffmpeg edit.
 *
 *   npx tsx scripts/voiceover.ts
 *
 * Env:
 *   PIPER_BIN    piper executable (default: /tmp/piper-venv/bin/piper or PATH)
 *   PIPER_MODEL  onnx voice (default: /tmp/piper-voices/en_US-ryan-high.onnx)
 *
 * Output: docs/.video/vo/line-XX.wav + docs/.video/vo/manifest.json
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const ROOT = process.cwd();
const WORK = path.join(ROOT, "docs", ".video");
const VO = path.join(WORK, "vo");
const PIPER_BIN = process.env.PIPER_BIN ?? "/tmp/piper-venv/bin/piper";
const PIPER_MODEL = process.env.PIPER_MODEL ?? "/tmp/piper-voices/en_US-ryan-high.onnx";

interface Markers {
  sample: {
    tokens: number;
    medianSlip: number;
    over10: number;
    volume: number;
    exitDepth: number;
    ratio: number;
    mirageCount: number;
  };
  featured: {
    symbol: string;
    score: number;
    volume: number;
    impact10: number;
    impact50: number;
    top10: number | null;
    exitDepth: number;
  };
}

interface Line {
  id: string;
  text: string;
  start: number;
}

const ONES = [
  "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine",
  "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen",
  "seventeen", "eighteen", "nineteen",
];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

function words(n: number): string {
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : "");
  if (n < 1000) {
    return `${ONES[Math.floor(n / 100)]} hundred${n % 100 ? ` and ${words(n % 100)}` : ""}`;
  }
  return String(n);
}

function decimalWords(value: number, digits = 1): string {
  const fixed = value.toFixed(digits);
  const [whole, frac = "0"] = fixed.split(".");
  const fracWords = frac.split("").map((digit) => ONES[Number(digit)]).join(" ");
  return `${words(Number(whole))} point ${fracWords}`;
}

function spokenNumber(value: number): string {
  return Number.isInteger(value) ? words(value) : decimalWords(value);
}

function percentWords(value: number): string {
  return `${decimalWords(value)} percent`;
}

function moneyMillions(value: number): string {
  const millions = Math.round(value / 1e5) / 10;
  return `${Number.isInteger(millions) ? words(millions) : decimalWords(millions)} million dollars`;
}

function moneyThousands(value: number): string {
  const total = Math.round(value);
  if (total < 1000) return `${words(total)} dollars`;
  const thousands = Math.floor(total / 1000);
  const rest = total % 1000;
  return `${words(thousands)} thousand${rest ? ` ${words(rest)}` : ""} dollars`;
}

async function synthesize(text: string, out: string, usePiper: boolean) {
  if (usePiper) {
    const result = spawnSync(
      PIPER_BIN,
      [
        "-m", PIPER_MODEL,
        "-f", out,
        "--length-scale", "0.96",
        "--sentence-silence", "0.22",
      ],
      { input: `${text}\n`, encoding: "utf8" },
    );
    if (result.status === 0) return "piper";
    console.warn(`piper failed (${result.stderr?.slice(0, 200)}); falling back to espeak-ng`);
  }
  const result = spawnSync(
    "espeak-ng",
    ["-v", "en-us+m3", "-s", "150", "-p", "32", "-a", "170", "-w", out, text],
    { encoding: "utf8" },
  );
  if (result.status !== 0) throw new Error(`espeak-ng failed: ${result.stderr}`);
  return "espeak-ng";
}

function duration(file: string): number {
  const result = spawnSync(
    "ffprobe",
    ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file],
    { encoding: "utf8" },
  );
  return Number(result.stdout.trim());
}

function polish(input: string, output: string) {
  const result = spawnSync(
    "ffmpeg",
    [
      "-y", "-v", "error", "-i", input,
      "-af",
      "highpass=f=75,lowpass=f=12000,acompressor=threshold=0.12:ratio=3:attack=8:release=180,aecho=0.86:0.55:20:0.035,volume=1.25",
      "-ar", "48000", "-ac", "2", output,
    ],
    { encoding: "utf8" },
  );
  if (result.status !== 0) throw new Error(`ffmpeg polish failed: ${result.stderr}`);
}

async function main() {
  const markers = JSON.parse(await readFile(path.join(WORK, "markers.json"), "utf8")) as Markers;
  const s = markers.sample;
  const f = markers.featured;

  const lines: Line[] = [
    {
      id: "01",
      start: 0.45,
      text: "Every crypto dashboard shows you the price. Almost none show you the door.",
    },
    {
      id: "02",
      start: 4.9,
      text: `This is Tidepool. ${words(s.tokens)} Solana tokens. One question: what does it cost to sell ten thousand dollars?`,
    },
    {
      id: "03",
      start: 10.9,
      text: `The median moves ${spokenNumber(s.medianSlip)} percent. Nearly half move more.`,
    },
    {
      id: "03b",
      start: 15.6,
      text: "The tape is not the door.",
    },
    {
      id: "04",
      start: 19.3,
      text: "Pull the tape.",
    },
    {
      id: "05",
      start: 20.9,
      text: `${words(Math.round(s.ratio))} times more tape than door. A quote is not a door.`,
    },
    {
      id: "06",
      start: 26.2,
      text: `The evidence board ranks big tape with no exit. This one printed nearly fourteen million dollars; a ten-thousand-dollar sell moves it ${percentWords(f.impact10)}. Score: ${words(f.score)}.`,
    },
    {
      id: "07",
      start: 37.2,
      text: `At fifty thousand dollars, the impact jumps to ${percentWords(f.impact50)}. That is not a trading cost. That is a different market.`,
    },
    {
      id: "08",
      start: 44.65,
      text: `Top ten wallets hold ${f.top10 === null ? "most of the supply" : percentWords(f.top10)}. ${moneyThousands(f.exitDepth)} of exit depth. The door is not there.`,
    },
    {
      id: "09",
      start: 52.8,
      text: "Every case file ships as a protest poster. Verdict, number, caveat, QR. Made to travel.",
    },
    {
      id: "10",
      start: 63.2,
      text: "Tidepool. A quote is not a door.",
    },
  ];

  const piperAvailable =
    existsSync(PIPER_MODEL) && spawnSync(PIPER_BIN, ["--version"], { encoding: "utf8" }).status === 0;
  console.log(`[vo] engine: ${piperAvailable ? "piper" : "espeak-ng"}`);

  await rm(VO, { recursive: true, force: true });
  await mkdir(VO, { recursive: true });

  const manifest: Array<{ id: string; file: string; start: number; duration: number; text: string }> = [];
  for (const line of lines) {
    const raw = path.join(VO, `raw-${line.id}.wav`);
    const polished = path.join(VO, `line-${line.id}.wav`);
    const engine = await synthesize(line.text, raw, piperAvailable);
    polish(raw, polished);
    const length = duration(polished);
    manifest.push({ id: line.id, file: polished, start: line.start, duration: Number(length.toFixed(3)), text: line.text });
    console.log(`[vo] ${line.id} ${engine} ${length.toFixed(2)}s @ ${line.start.toFixed(2)}s — ${line.text.slice(0, 60)}…`);
  }

  for (let i = 0; i < manifest.length - 1; i += 1) {
    const end = manifest[i].start + manifest[i].duration;
    if (end > manifest[i + 1].start) {
      console.warn(`[vo] overlap: line ${manifest[i].id} ends at ${end.toFixed(2)} after ${manifest[i + 1].id} starts`);
    }
  }

  await writeFile(path.join(VO, "manifest.json"), JSON.stringify(manifest, null, 2));
  console.log(`[vo] wrote ${manifest.length} lines to ${VO}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
