/**
 * Render the motion cards and caption overlays for the Tidepool demo cut.
 *
 * Motion cards are captured frame-by-frame at 30fps (deterministic, no video
 * recorder lead-in): title, Exhibit A chapter, end card. Captions are
 * transparent 1920x1080 PNGs that the ffmpeg edit fades over the footage.
 *
 *   npx tsx scripts/render-demo-cards.ts
 *
 * Input:  docs/.video/markers.json + docs/.video/poster.png
 * Output: docs/.video/cards/<name>/f%04d.png + docs/.video/overlays/*.png
 */
import { chromium, type Page } from "playwright";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import QRCode from "qrcode";

const ROOT = process.cwd();
const WORK = path.join(ROOT, "docs", ".video");
const CARDS = path.join(WORK, "cards");
const OVERLAYS = path.join(WORK, "overlays");
const FPS = 30;

const INK = "#0c0c0b";
const PAPER = "#f1ece0";
const RED = "#d3261a";
const DIM = "#8d8574";

interface Markers {
  sample: {
    tokens: number;
    pools: number;
    medianSlip: number;
    over10: number;
    volumeLabel: string;
    exitDepthLabel: string;
    ratioLabel: string;
    coverageLabel: string;
    mirageVolumeLabel: string;
    mirageCount: number;
  };
  featured: {
    symbol: string;
    verdict: string;
    score: number;
    volumeLabel: string;
    exitDepthLabel: string;
    impact10Label: string;
    impact50Label: string;
    top10Label: string;
    top1: number | null;
  };
}

const FONT_DISPLAY = '"DejaVu Sans Condensed", "DejaVu Sans", sans-serif';
const FONT_SERIF = '"DejaVu Serif", Georgia, serif';
const FONT_MONO = '"DejaVu Sans Mono", "DejaVu Sans Mono", monospace';

function baseCss(background: string) {
  return `
    * { margin: 0; padding: 0; box-sizing: border-box; }
    html, body { width: 1920px; height: 1080px; overflow: hidden; }
    body {
      background: ${background};
      color: ${PAPER};
      font-family: ${FONT_SERIF};
      -webkit-font-smoothing: antialiased;
    }
    .display { font-family: ${FONT_DISPLAY}; font-weight: 900; letter-spacing: -0.035em; }
    .mono { font-family: ${FONT_MONO}; }
    .red { color: ${RED}; }
    .grain {
      position: absolute; inset: 0; pointer-events: none; opacity: .55;
      background-image:
        repeating-linear-gradient(0deg, rgba(241,236,224,.05) 0 1px, transparent 1px 4px),
        radial-gradient(rgba(241,236,224,.10) 0.6px, transparent 0.6px);
      background-size: auto, 5px 5px;
    }
  `;
}

function titleHtml() {
  return `<!doctype html><html><head><meta charset="utf-8"><style>${baseCss(INK)}
    .stage { position: absolute; inset: 0; padding: 66px 88px 60px; display: flex; flex-direction: column; }
    .topline { height: 9px; background: ${RED}; width: 0%; }
    .mast { display: flex; justify-content: space-between; margin-top: 22px; font: 700 19px/1 ${FONT_MONO}; letter-spacing: .22em; opacity: 0; }
    .mast span:last-child { color: ${DIM}; }
    .kicker { margin-top: 12px; font: 700 17px/1.4 ${FONT_MONO}; letter-spacing: .2em; color: ${DIM}; opacity: 0; }
    .big { flex: 1; display: flex; flex-direction: column; justify-content: center; padding-bottom: 26px; }
    .row { overflow: hidden; }
    .row span { display: inline-block; font-family: ${FONT_DISPLAY}; font-weight: 900; font-size: 186px; line-height: .86; letter-spacing: -.035em; text-transform: uppercase; }
    .r1 { opacity: 0; transform: translateY(80px); }
    .r2 { opacity: 0; transform: translateY(96px); }
    .door { color: ${RED}; display: inline-block; transform-origin: 90% 80%; }
    .bar { position: absolute; left: 88px; bottom: 74px; width: 3px; height: 0; background: ${RED}; }
    .foot { display: flex; justify-content: space-between; align-items: flex-end; font: 700 16px/1.5 ${FONT_MONO}; letter-spacing: .18em; color: ${DIM}; opacity: 0; }
    .foot b { color: ${PAPER}; font-weight: 700; }
    .mark { color: ${RED}; }
    .stage { transform-origin: 50% 46%; }
  </style></head><body>
    <div class="grain"></div>
    <div class="stage" id="stage">
      <div class="topline" id="topline"></div>
      <div class="mast" id="mast"><span>TIDEPOOL <span class="red">/</span> THE EXIT LEDGER</span><span>SOLANA</span></div>
      <div class="kicker" id="kicker">THE $10,000 EXIT TEST · NO. 001</div>
      <div class="big">
        <div class="row r1" id="r1"><span>A QUOTE</span></div>
        <div class="row r2" id="r2"><span>IS NOT</span> <span class="door" id="door">A DOOR.</span></div>
      </div>
      <div class="foot" id="foot"><span><b>ESTIMATES, NOT QUOTES</b> · LIVE ON-CHAIN DEPTH</span><span class="mark">COINGECKO LONG TAIL 2026</span></div>
      <div class="bar" id="bar"></div>
    </div>
    <script>
      (() => {
      const clamp = (v) => Math.max(0, Math.min(1, v));
      const ease = (v) => 1 - Math.pow(1 - clamp(v), 3);
      const $ = (id) => document.getElementById(id);
      const stage = $("stage"), topline = $("topline"), mast = $("mast"), kicker = $("kicker");
      const r1 = $("r1"), r2 = $("r2"), door = $("door"), foot = $("foot"), bar = $("bar");
      window.__setT = (t) => {
        topline.style.width = (ease(t / 0.55) * 100) + "%";
        mast.style.opacity = clamp((t - 0.08) / 0.35);
        kicker.style.opacity = clamp((t - 0.3) / 0.4);
        const a = ease((t - 0.25) / 0.65);
        r1.style.opacity = a;
        r1.style.transform = "translateY(" + ((1 - a) * 80) + "px)";
        const b = ease((t - 0.6) / 0.75);
        r2.style.opacity = b;
        r2.style.transform = "translateY(" + ((1 - b) * 96) + "px)";
        const d = ease((t - 1.15) / 0.4);
        door.style.transform = "scale(" + (0.72 + d * 0.28) + ")";
        foot.style.opacity = clamp((t - 1.35) / 0.5);
        bar.style.height = (clamp((t - 0.9) / 0.7) * 260) + "px";
        stage.style.transform = "scale(" + (1 + 0.014 * clamp(t / 3.4)) + ")";
      };
      window.__setT(0);
      })();
    </script>
  </body></html>`;
}

function chapterHtml() {
  return `<!doctype html><html><head><meta charset="utf-8"><style>${baseCss(INK)}
    .stage { position: absolute; inset: 0; padding: 76px 90px; display: flex; flex-direction: column; justify-content: center; }
    .kicker { font: 700 22px/1 ${FONT_MONO}; letter-spacing: .28em; color: ${RED}; opacity: 0; }
    .h { margin-top: 22px; font-family: ${FONT_DISPLAY}; font-weight: 900; font-size: 150px; line-height: .84; letter-spacing: -.035em; text-transform: uppercase; }
    .h .l { display: block; overflow: hidden; padding-bottom: .09em; margin-bottom: -.09em; }
    .h .l span { display: block; transform: translateY(110%); }
    .rule { margin-top: 30px; height: 8px; background: ${RED}; width: 0%; }
    .note { margin-top: 18px; font: 700 17px/1.5 ${FONT_MONO}; letter-spacing: .18em; color: ${DIM}; opacity: 0; }
    .no { position: absolute; right: 90px; top: 76px; font: 700 90px/1 ${FONT_DISPLAY}; color: rgba(211,38,26,.22); }
  </style></head><body>
    <div class="grain"></div>
    <div class="no">A</div>
    <div class="stage">
      <div class="kicker" id="kicker">EXHIBIT A · THE TAPE AND THE DOOR</div>
      <div class="h"><span class="l"><span id="l1">THE TAPE</span></span><span class="l"><span id="l2">IS NOT THE DOOR.</span></span></div>
      <div class="rule" id="rule"></div>
      <div class="note" id="note">24-HOUR VOLUME AGAINST THE DEPTH THAT CAN ACTUALLY LEAVE</div>
    </div>
    <script>
      (() => {
      const clamp = (v) => Math.max(0, Math.min(1, v));
      const ease = (v) => 1 - Math.pow(1 - clamp(v), 3);
      const l1 = document.getElementById("l1"), l2 = document.getElementById("l2");
      const kicker = document.getElementById("kicker"), rule = document.getElementById("rule"), note = document.getElementById("note");
      window.__setT = (t) => {
        kicker.style.opacity = clamp(t / 0.25);
        const a = ease((t - 0.08) / 0.4);
        l1.style.transform = "translateY(" + ((1 - a) * 110) + "%)";
        const b = ease((t - 0.2) / 0.45);
        l2.style.transform = "translateY(" + ((1 - b) * 110) + "%)";
        rule.style.width = (ease((t - 0.3) / 0.5) * 100) + "%";
        note.style.opacity = clamp((t - 0.55) / 0.35);
      };
      window.__setT(0);
      })();
    </script>
  </body></html>`;
}

function endHtml(qrDataUrl: string) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>${baseCss(INK)}
    .stage { position: absolute; inset: 0; padding: 66px 88px 60px; display: flex; flex-direction: column; }
    .topline { height: 9px; background: ${RED}; width: 100%; }
    .mast { display: flex; justify-content: space-between; margin-top: 22px; font: 700 18px/1 ${FONT_MONO}; letter-spacing: .22em; color: ${DIM}; }
    .mast b { color: ${PAPER}; }
    .center { flex: 1; display: flex; flex-direction: column; justify-content: center; padding-bottom: 14px; }
    .word { font-family: ${FONT_DISPLAY}; font-weight: 900; font-size: 192px; line-height: .8; letter-spacing: -.045em; opacity: 0; transform: translateX(-50px); }
    .tag { margin-top: 20px; font-family: ${FONT_SERIF}; font-size: 64px; line-height: 1.05; opacity: 0; transform: translateY(26px); }
    .tag .red { font-family: ${FONT_DISPLAY}; font-weight: 900; letter-spacing: -.02em; }
    .rule { margin-top: 28px; height: 7px; width: 0%; background: ${RED}; }
    .bottom { display: flex; justify-content: space-between; align-items: flex-end; gap: 40px; }
    .links { font: 700 17px/1.7 ${FONT_MONO}; letter-spacing: .06em; opacity: 0; }
    .links .label { color: ${RED}; letter-spacing: .18em; margin-right: 16px; }
    .links .big { font-size: 30px; letter-spacing: -.01em; }
    .links .small { color: ${DIM}; margin-top: 8px; }
    .qrbox { display: flex; align-items: center; gap: 18px; opacity: 0; }
    .qrbox img { width: 150px; height: 150px; background: ${PAPER}; padding: 8px; }
    .qrcap { font: 700 13px/1.6 ${FONT_MONO}; letter-spacing: .18em; color: ${DIM}; max-width: 150px; }
    .foot { display: flex; justify-content: space-between; margin-top: 34px; font: 700 14px/1.5 ${FONT_MONO}; letter-spacing: .16em; color: ${DIM}; opacity: 0; }
    .foot b { color: ${PAPER}; }
  </style></head><body>
    <div class="grain"></div>
    <div class="stage">
      <div class="topline"></div>
      <div class="mast"><span><b>TIDEPOOL</b> / THE EXIT LEDGER</span><span>EST. 2026 · SOLANA</span></div>
      <div class="center">
        <div class="word" id="word">TIDEPOOL</div>
        <div class="tag" id="tag">A quote is not <span class="red">a door.</span></div>
        <div class="rule" id="rule"></div>
        <div class="bottom" style="margin-top:34px">
          <div class="links" id="links">
            <div class="big"><span class="label">LIVE</span>tidepool-pearl.vercel.app</div>
            <div class="small"><span class="label">REPO</span>github.com/neuralmint/tidepool</div>
          </div>
          <div class="qrbox" id="qrbox">
            <img src="${qrDataUrl}" alt="QR to the live ledger" />
            <div class="qrcap">SCAN<br/>THE<br/>LEDGER</div>
          </div>
        </div>
      </div>
      <div class="foot" id="foot"><span><b>THE EXIT LEDGER</b> · COINGECKO LONG TAIL 2026</span><span>ESTIMATES, NOT QUOTES</span></div>
    </div>
    <script>
      (() => {
      const clamp = (v) => Math.max(0, Math.min(1, v));
      const ease = (v) => 1 - Math.pow(1 - clamp(v), 3);
      const $ = (id) => document.getElementById(id);
      window.__setT = (t) => {
        const a = ease((t - 0.1) / 0.6);
        $("word").style.opacity = a;
        $("word").style.transform = "translateX(" + ((1 - a) * -50) + "px)";
        $("tag").style.opacity = clamp((t - 0.55) / 0.5);
        $("tag").style.transform = "translateY(" + ((1 - clamp((t - 0.55) / 0.5)) * 26) + "px)";
        $("rule").style.width = (ease((t - 0.8) / 0.6) * 100) + "%";
        $("links").style.opacity = clamp((t - 1.15) / 0.5);
        $("qrbox").style.opacity = clamp((t - 1.45) / 0.5);
        $("foot").style.opacity = clamp((t - 1.8) / 0.5);
      };
      window.__setT(0);
      })();
    </script>
  </body></html>`;
}

function captionBlock(opts: {
  eyebrow: string;
  line: string;
  sub: string;
  align?: "left" | "right";
  width?: number;
  tone?: "ink" | "paper";
  big?: number;
}) {
  const ink = opts.tone === "paper";
  const bg = ink ? PAPER : "rgba(12,12,11,.93)";
  const fg = ink ? INK : PAPER;
  const subColor = ink ? "#5f5a4f" : DIM;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    ${baseCss("transparent")}
    body { background: transparent; }
    .wrap { position: absolute; ${opts.align === "right" ? "right" : "left"}: 88px; bottom: 74px; }
    .cap { display: inline-block; max-width: ${opts.width ?? 1160}px; background: ${bg}; border-left: 9px solid ${RED};
      padding: 22px 30px 24px; box-shadow: 14px 14px 0 rgba(211,38,26,.2); }
    .eyebrow { font: 700 17px/1.3 ${FONT_MONO}; letter-spacing: .22em; color: ${RED}; text-transform: uppercase; }
    .line { margin-top: 8px; font-family: ${FONT_DISPLAY}; font-weight: 900; font-size: ${opts.big ?? 58}px; line-height: .95; letter-spacing: -.025em; color: ${fg}; text-transform: uppercase; }
    .line .red { color: ${RED}; }
    .sub { margin-top: 10px; font: 700 15px/1.5 ${FONT_MONO}; letter-spacing: .1em; color: ${subColor}; text-transform: uppercase; }
  </style></head><body><div class="wrap"><div class="cap">
    <div class="eyebrow">${opts.eyebrow}</div>
    <div class="line">${opts.line}</div>
    <div class="sub">${opts.sub}</div>
  </div></div></body></html>`;
}

function ratioOverlay(markers: Markers) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    ${baseCss("transparent")}
    body { background: transparent; }
    .wrap { position: absolute; right: 76px; top: 296px; text-align: right; }
    .num { font-family: ${FONT_DISPLAY}; font-weight: 900; font-size: 250px; line-height: .78; letter-spacing: -.05em; color: ${RED}; text-shadow: 10px 10px 0 rgba(12,12,11,.35); }
    .unit { font: 700 20px/1 ${FONT_MONO}; letter-spacing: .26em; color: ${PAPER}; background: ${INK}; padding: 12px 16px; display: inline-block; margin-top: 8px; }
    .note { margin-top: 10px; font: 700 15px/1.5 ${FONT_MONO}; letter-spacing: .12em; color: ${PAPER}; background: rgba(12,12,11,.86); padding: 8px 12px; display: inline-block; }
  </style></head><body><div class="wrap">
    <div class="num">${markers.sample.ratioLabel.replace("×", "")}<span style="font-size:.45em">×</span></div>
    <div class="unit">TAPE PER DOOR</div>
    <div class="note">${markers.sample.coverageLabel} OF EXIT DEPTH PER $1 TRADED</div>
  </div></body></html>`;
}

function posterOverlay() {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    ${baseCss("transparent")}
    body { background: transparent; }
    .wrap { position: absolute; left: 88px; bottom: 64px; }
    .eyebrow { font: 700 16px/1.4 ${FONT_MONO}; letter-spacing: .24em; color: ${RED}; }
    .line { margin-top: 6px; font-family: ${FONT_DISPLAY}; font-weight: 900; font-size: 62px; line-height: .92; letter-spacing: -.03em; color: ${PAPER}; text-shadow: 0 2px 18px rgba(0,0,0,.55); }
    .sub { margin-top: 10px; font: 700 15px/1.5 ${FONT_MONO}; letter-spacing: .12em; color: ${DIM}; }
  </style></head><body><div class="wrap">
    <div class="eyebrow">THE OUTPUT IS NOT A DASHBOARD CARD</div>
    <div class="line">MADE TO TRAVEL<span class="red">.</span></div>
    <div class="sub">1200 × 640 · PNG / SVG / JSON · CAVEAT + QR PRINTED IN THE IMAGE</div>
  </div></body></html>`;
}

async function renderFrames(
  page: Page,
  name: string,
  html: string,
  seconds: number,
) {
  const dir = path.join(CARDS, name);
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  page.on("pageerror", (err) => console.error(`[card:${name}] pageerror`, err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") console.error(`[card:${name}] console`, msg.text());
  });
  await page.setContent(html, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  const total = Math.round(seconds * FPS);
  for (let i = 0; i < total; i += 1) {
    await page.evaluate((t) => {
      // The card document owns this hook; it is created by the inline scene script.
      const scene = window as typeof window & { __setT?: (time: number) => void };
      scene.__setT?.(t);
    }, i / FPS);
    await page.screenshot({
      path: path.join(dir, `f${String(i + 1).padStart(4, "0")}.png`),
      animations: "disabled",
    });
  }
  console.log(`[card] ${name}: ${total} frames`);
}

async function renderStill(
  page: Page,
  name: string,
  html: string,
  transparent = true,
) {
  await page.setContent(html, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: path.join(OVERLAYS, `${name}.png`),
    omitBackground: transparent,
  });
  console.log(`[overlay] ${name}`);
}

async function main() {
  const markers = JSON.parse(await readFile(path.join(WORK, "markers.json"), "utf8")) as Markers;
  await rm(CARDS, { recursive: true, force: true });
  await rm(OVERLAYS, { recursive: true, force: true });
  await mkdir(CARDS, { recursive: true });
  await mkdir(OVERLAYS, { recursive: true });

  const qr = await QRCode.toDataURL("https://tidepool-pearl.vercel.app", {
    margin: 1,
    width: 320,
    color: { dark: INK, light: PAPER },
  });

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });

  await renderFrames(page, "title", titleHtml(), 3.4);
  await renderFrames(page, "chapter-tape", chapterHtml(), 1.35);
  await renderFrames(page, "end", endHtml(qr), 6.2);

  const f = markers.featured;
  const s = markers.sample;
  await renderStill(
    page,
    "cap-tape",
    captionBlock({
      eyebrow: "Exhibit A · volume is not exit",
      line: `THE TAPE IS NOT <span class="red">THE DOOR.</span>`,
      sub: `${s.volumeLabel} of 24H volume against ${s.exitDepthLabel} of exit depth at −10%`,
      width: 1180,
      big: 58,
      tone: "paper",
    }),
  );
  await renderStill(
    page,
    "cap-ticket",
    captionBlock({
      eyebrow: "Size the exit · $10K → $50K",
      line: `<span class="red">${f.impact10Label} → ${f.impact50Label}</span> PRICE MOVE`,
      sub: "One preset. Same pool. A different market.",
      width: 1120,
      big: 62,
    }),
  );
  await renderStill(
    page,
    "cap-risk",
    captionBlock({
      eyebrow: "Holder concentration · risk",
      line: `ONE WALLET HOLDS <span class="red">${f.top1 === null ? "MOST" : `${f.top1.toFixed(1)}%`}</span>`,
      sub: `TOP 10 ${f.top10Label} · ${f.exitDepthLabel} EXIT DEPTH · MINT AUTHORITY REVOKED`,
      width: 1080,
      big: 58,
    }),
  );
  await renderStill(page, "cap-poster", posterOverlay(), true);
  await renderStill(page, "ratio-bug", ratioOverlay(markers), true);

  // A compact quote stamp used on the closing hero shot.
  await renderStill(
    page,
    "cap-quote",
    `<!doctype html><html><head><meta charset="utf-8"><style>
      ${baseCss("transparent")}
      body { background: transparent; }
      .wrap { position: absolute; left: 88px; bottom: 80px; }
      .slab { background: ${PAPER}; color: ${INK}; padding: 20px 28px 22px; border-top: 8px solid ${RED}; box-shadow: 14px 14px 0 rgba(12,12,11,.18); }
      .k { font: 700 15px/1.4 ${FONT_MONO}; letter-spacing: .24em; color: ${RED}; }
      .q { margin-top: 6px; font-family: ${FONT_SERIF}; font-size: 54px; line-height: 1; letter-spacing: -.02em; }
      .q b { font-family: ${FONT_DISPLAY}; font-weight: 900; }
    </style></head><body><div class="wrap"><div class="slab">
      <div class="k">TIDEPOOL · THE EXIT LEDGER</div>
      <div class="q">A quote is not <b>a door.</b></div>
    </div></div></body></html>`,
    true,
  );

  await writeFile(
    path.join(WORK, "cards.json"),
    JSON.stringify(
      {
        fps: FPS,
        title: 3.4,
        chapterTape: 1.35,
        end: 6.2,
      },
      null,
      2,
    ),
  );

  await browser.close();
  console.log("[done] cards + overlays rendered");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
