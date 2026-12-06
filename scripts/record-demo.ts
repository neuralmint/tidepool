/**
 * Record a scripted walkthrough (silent, captioned) with Playwright, then
 * transcode to MP4 with ffmpeg if available.
 *
 *   npm run start -- --port 3100 &
 *   npm run demo:record
 *
 * Output: docs/demo-preview.mp4 (plus the raw .webm when ffmpeg is missing).
 * This is a preview; DEMO_SCRIPT.md is the narrated shot list for the real
 * submission video.
 */
import { chromium } from "playwright";
import type { Page } from "playwright";
import { mkdir, readdir, rm, rename } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import path from "node:path";

const BASE = process.env.BASE_URL ?? "http://localhost:3100";
const ROOT = process.cwd();
const VIDEO_DIR = path.join(ROOT, "docs", ".video");
const OUT_MP4 = path.join(ROOT, "docs", "demo-preview.mp4");


async function caption(page: Page, text: string, sub = "") {
  await page.evaluate(
    ({ text, sub }) => {
      let el = document.getElementById("tp-caption");
      if (!el) {
        el = document.createElement("div");
        el.id = "tp-caption";
        const style = document.createElement("style");
        style.textContent = `#tp-caption{position:fixed;left:0;right:0;bottom:0;z-index:2147483647;background:linear-gradient(180deg,rgba(5,11,18,0) 0%,rgba(5,11,18,.92) 28%,rgba(5,11,18,.98) 100%);color:#e9f4fb;font:500 20px/1.4 "Liberation Sans",system-ui,sans-serif;padding:46px 40px 26px;pointer-events:none;letter-spacing:-.01em}#tp-caption b{color:#5eead4}#tp-caption small{display:block;color:#8ba3b6;font-size:13px;margin-top:6px;letter-spacing:.04em}`;
        document.head.appendChild(style);
        document.body.appendChild(el);
      }
      el.innerHTML = `${text}${sub ? `<small>${sub}</small>` : ""}`;
    },
    { text, sub },
  );
}

async function main() {
  await rm(VIDEO_DIR, { recursive: true, force: true });
  await mkdir(VIDEO_DIR, { recursive: true });
  await mkdir(path.join(ROOT, "docs"), { recursive: true });

  const discovery = await (await fetch(`${BASE}/api/discover`)).json();
  const tokens = discovery.tokens as Array<{ address: string; symbol: string; exit: { verdict: string }; volume24hUsd: number | null }>;
  const mirage = tokens
    .filter((token) => token.exit.verdict === "trap" || token.exit.verdict === "thin")
    .sort((a, b) => (b.volume24hUsd ?? 0) - (a.volume24hUsd ?? 0));
  const trap = mirage[0] ?? tokens[0];
  const stats = discovery.stats;

  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    recordVideo: { dir: VIDEO_DIR, size: { width: 1280, height: 720 } },
  });
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);

  // 1. Hero
  await page.goto(BASE, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await caption(
    page,
    `A $10k exit costs <b>${stats.medianSlipFor10kPct}%</b> on the median long-tail Solana token`,
    `n=${stats.tokensReturned} tokens · ${stats.poolsScanned} pools · ${stats.pctTokensOver10PctSlip}% move >10% on a $10k sell`,
  );
  await page.waitForTimeout(7000);

  // 2. Mirage board
  await page.locator("#mirage").scrollIntoViewIfNeeded();
  await page.waitForTimeout(600);
  await caption(
    page,
    `The tape runs <b>${(stats.totalVolume24hUsd / Math.max(1, stats.totalExitDepth10Usd)).toFixed(0)}×</b> the depth that could absorb it`,
    `${(stats.exitCoverage * 100).toFixed(1)}¢ of 10%-impact exit depth per $1 of 24h volume`,
  );
  await page.waitForTimeout(6500);

  // 3. Open the mirage token shown at the top of the board
  const rowLink = page.locator(`#mirage tbody tr a[href="/token/${trap.address}"]`).first();
  if (await rowLink.count()) await rowLink.click();
  else await page.goto(`${BASE}/token/${trap.address}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.waitForLoadState("domcontentloaded", { timeout: 60_000 });
  await page.waitForTimeout(900);
  await caption(page, `<b>${trap.symbol}</b> — the exit report`, "verdict, exit ladder and holder concentration on one page");
  await page.waitForTimeout(7000);

  // 4. Size a bigger exit
  const preset = page.locator("button", { hasText: "$50k" }).first();
  if (await preset.count()) {
    await preset.click();
    await page.waitForTimeout(500);
  }
  await caption(page, "Size the exit, not just the price", "constant-product impact estimate; the caveat is printed with the number");
  await page.waitForTimeout(5000);

  // 5. Risk and holders
  await page.getByRole("heading", { name: "Holder concentration" }).scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  await caption(page, "Concentration and mint authority are part of the exit", "Solana mint state via RPC · holder labels via RugCheck");
  await page.waitForTimeout(6000);

  // 6. Share card
  await page.goto(`${BASE}/card/${trap.address}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => window.scrollTo(0, 180));
  await page.waitForTimeout(500);
  await caption(page, "A share card generated from the same numbers", "PNG + SVG + JSON endpoints · QR to Solscan");
  await page.waitForTimeout(6000);

  // 7. Watchlist + scan
  await page.goto(`${BASE}/watchlist`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.waitForTimeout(600);
  await caption(page, "Watchlists alert on exit-relevant movement", "liquidity drains, volume spikes, pumps and dumps since the baseline");
  await page.waitForTimeout(4500);
  const scan = page.locator("button", { hasText: "Scan watchlist now" });
  if (await scan.count()) {
    await scan.click();
    await page.waitForTimeout(2500);
  }
  const timeline = page.locator(".alert-item").first();
  if (await timeline.count()) {
    await timeline.scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
  }
  await page.waitForTimeout(2000);

  // 8. Method
  await page.goto(`${BASE}/method`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.waitForTimeout(500);
  await caption(page, "One stated model. Every number traceable.", "CoinGecko onchain + markets · Solana RPC · RugCheck indexer");
  await page.waitForTimeout(6000);

  // 9. Close
  await page.goto(BASE, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await caption(page, "<b>Tidepool</b> — the exit is the insight.", "Coingecko Long Tail · Analytics, Data & Media");
  await page.waitForTimeout(5000);

  await context.close();
  await browser.close();

  const files = await readdir(VIDEO_DIR);
  const webm = files.find((file) => file.endsWith(".webm"));
  if (!webm) throw new Error("Playwright produced no video");
  const source = path.join(VIDEO_DIR, webm);

  const ffmpeg = spawnSync(
    "ffmpeg",
    ["-y", "-i", source, "-vf", "scale=1280:720:flags=lanczos,fps=30", "-c:v", "libx264", "-preset", "medium", "-crf", "23", "-pix_fmt", "yuv420p", "-movflags", "+faststart", OUT_MP4],
    { stdio: "inherit" },
  );

  if (ffmpeg.status === 0) {
    await rm(VIDEO_DIR, { recursive: true, force: true });
    console.log(`Recorded ${OUT_MP4}`);
  } else {
    await rename(source, path.join(ROOT, "docs", "demo-preview.webm"));
    console.warn("ffmpeg failed; kept docs/demo-preview.webm instead.");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
