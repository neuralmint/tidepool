/**
 * Cinematic demo recorder for Tidepool.
 *
 * Records separate, clean clips at 1920x1080 (30fps delivery) from the real
 * app, against a frozen-but-real snapshot of the live CoinGecko/Solana data.
 *
 *   1. warm the live providers through the running server
 *   2. copy the cache, extend its TTLs, start a second server on that snapshot
 *   3. record each beat as its own Playwright video
 *   4. dump docs/.video/markers.json for the edit (captions, VO, trims)
 *
 * Usage:
 *   npm run start -- -p 3204            # live app (warm source)
 *   npx tsx scripts/record-demo-luna.ts [--prepare-only] [--clips=hero,tape]
 *
 * Output: docs/.video/raw/<clip>.webm + docs/.video/markers.json
 * The edit is scripts/edit-demo.sh.
 */
import { chromium, type Browser, type Locator, type Page } from "playwright";
import { spawn, type ChildProcess } from "node:child_process";
import { createWriteStream } from "node:fs";
import {
  cp,
  mkdir,
  readdir,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import path from "node:path";

const ROOT = process.cwd();
const LIVE_BASE = process.env.BASE_URL ?? "http://localhost:3204";
const DEMO_PORT = Number(process.env.DEMO_PORT ?? 3205);
const DEMO_BASE = `http://localhost:${DEMO_PORT}`;
const WORK = path.join(ROOT, "docs", ".video");
const RAW = path.join(WORK, "raw");
const SNAPSHOT = path.join(WORK, "snapshot");

const args = process.argv.slice(2);
const PREPARE_ONLY = args.includes("--prepare-only");
const REUSE = args.includes("--reuse");
const ONLY = (args.find((a) => a.startsWith("--clips="))?.slice(8) ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

type Json = any;

interface Marker {
  label: string;
  ms: number;
}

interface ClipResult {
  name: string;
  file: string;
  url: string;
  durationMs: number;
  events: Marker[];
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function getJson(url: string, timeoutMs = 120_000): Promise<Json> {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`${url} -> ${res.status}`);
  return res.json();
}

function pickMirage(discovery: Json): Json {
  const mirage = (discovery.tokens as Json[]).filter(
    (token) => token.exit.verdict === "trap" || token.exit.verdict === "thin",
  );
  const ranked = mirage.sort((a, b) => (b.volume24hUsd ?? 0) - (a.volume24hUsd ?? 0));
  return ranked[0] ?? discovery.tokens[0];
}

async function warmLive(featured: Json) {
  console.log(`[snapshot] warming live data for ${featured.symbol} ${featured.address}`);
  await getJson(`${LIVE_BASE}/api/token/${featured.address}`);
  await getJson(`${LIVE_BASE}/api/brief/${featured.address}?format=json`);
  const png = await fetch(`${LIVE_BASE}/api/brief/${featured.address}?format=png`, {
    signal: AbortSignal.timeout(120_000),
  });
  if (!png.ok) throw new Error(`poster warm failed: ${png.status}`);
  await png.arrayBuffer();
}

async function freezeCache() {
  const src = path.join(ROOT, "data", "cache");
  const dest = path.join(SNAPSHOT, "cache");
  await rm(SNAPSHOT, { recursive: true, force: true });
  await mkdir(dest, { recursive: true });
  await cp(src, dest, { recursive: true });
  const files = (await readdir(dest)).filter((file) => file.endsWith(".json"));
  const now = Date.now();
  for (const file of files) {
    const target = path.join(dest, file);
    const entry = JSON.parse(await readFile(target, "utf8"));
    if (typeof entry.expiresAt === "number") {
      entry.expiresAt = now + 6 * 60 * 60 * 1000;
      entry.staleUntil = now + 12 * 60 * 60 * 1000;
    }
    await writeFile(target, JSON.stringify(entry));
  }
  console.log(`[snapshot] froze ${files.length} cache entries`);
}

let demoServer: ChildProcess | null = null;

async function startDemoServer() {
  const logPath = path.join(WORK, "server.log");
  const log = createWriteStream(logPath, { flags: "w" });
  const bin = path.join(ROOT, "node_modules", ".bin", "next");
  demoServer = spawn(bin, ["start", "-p", String(DEMO_PORT)], {
    cwd: ROOT,
    env: { ...process.env, TIDEPOOL_DATA_DIR: SNAPSHOT, PORT: String(DEMO_PORT) },
    stdio: ["ignore", "pipe", "pipe"],
    detached: true,
  });
  demoServer.stdout?.pipe(log);
  demoServer.stderr?.pipe(log);
  for (let i = 0; i < 60; i += 1) {
    try {
      const health = await getJson(`${DEMO_BASE}/api/health`, 4000);
      if (health?.mode) {
        console.log(`[snapshot] demo server ready on ${DEMO_BASE}`);
        return;
      }
    } catch {
      /* not up yet */
    }
    await sleep(500);
  }
  throw new Error("demo server did not start");
}

async function stopDemoServer() {
  if (!demoServer?.pid) return;
  try {
    process.kill(-demoServer.pid, "SIGTERM");
  } catch {
    /* already gone */
  }
  demoServer = null;
  await sleep(300);
}

function installCleanup() {
  const stop = () => {
    try {
      if (demoServer?.pid) process.kill(-demoServer.pid, "SIGTERM");
    } catch {
      /* noop */
    }
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}

/** A screen-recorder cursor + click ripple, so actions read on video. */
const CURSOR_INIT = `
(() => {
  if (window.__tidepoolCursor) return;
  window.__tidepoolCursor = true;
  const boot = () => {
    if (!document.body) return setTimeout(boot, 20);
    const style = document.createElement("style");
    style.textContent = \`
      html::-webkit-scrollbar, body::-webkit-scrollbar { width: 0 !important; height: 0 !important; }
      html { scrollbar-width: none !important; scroll-behavior: auto !important; }
      #tp-cursor { position: fixed; left: 0; top: 0; width: 20px; height: 20px; margin: -10px 0 0 -10px;
        border: 2px solid #d3261a; border-radius: 50%; background: rgba(211,38,26,.16);
        box-shadow: 0 0 0 2px rgba(241,236,224,.72); z-index: 2147483647; pointer-events: none;
        transition: width .08s ease, height .08s ease, margin .08s ease; }
      #tp-cursor::after { content: ""; position: absolute; left: 50%; top: 50%; width: 4px; height: 4px;
        margin: -2px; background: #d3261a; border-radius: 50%; }
      #tp-cursor[data-down="true"] { width: 10px; height: 10px; margin: -5px 0 0 -5px; }
      #tp-ripple { position: fixed; left: 0; top: 0; width: 12px; height: 12px; margin: -6px 0 0 -6px;
        border: 2px solid #d3261a; border-radius: 50%; z-index: 2147483646; pointer-events: none;
        animation: tp-rip .55s cubic-bezier(.2,.7,.3,1) forwards; }
      @keyframes tp-rip { to { transform: scale(5.5); opacity: 0; } }
    \`;
    document.head.appendChild(style);
    const cursor = document.createElement("div");
    cursor.id = "tp-cursor";
    document.body.appendChild(cursor);
    window.addEventListener("mousemove", (event) => {
      cursor.style.left = event.clientX + "px";
      cursor.style.top = event.clientY + "px";
    }, { passive: true });
    window.addEventListener("mousedown", (event) => {
      cursor.dataset.down = "true";
      const rip = document.createElement("div");
      rip.id = "tp-ripple";
      rip.style.left = event.clientX + "px";
      rip.style.top = event.clientY + "px";
      document.body.appendChild(rip);
      setTimeout(() => rip.remove(), 650);
    }, { passive: true });
    window.addEventListener("mouseup", () => { delete cursor.dataset.down; }, { passive: true });
  };
  boot();
})();
`;

async function smoothScroll(page: Page, y: number, duration = 900) {
  const start = await page.evaluate(() => window.scrollY);
  const steps = Math.max(14, Math.round(duration / 24));
  for (let i = 1; i <= steps; i += 1) {
    const p = i / steps;
    const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    await page.evaluate((top) => window.scrollTo(0, top), start + (y - start) * eased);
    await page.waitForTimeout(duration / steps);
  }
}

async function scrollToSelector(page: Page, selector: string, offset = 120, duration = 900) {
  const y = await page.evaluate(
    ({ selector, offset }) => {
      const el = document.querySelector(selector);
      if (!el) return window.scrollY;
      return Math.max(0, el.getBoundingClientRect().top + window.scrollY - offset);
    },
    { selector, offset },
  );
  await smoothScroll(page, y, duration);
  return y;
}

async function hoverElement(page: Page, selector: string, pad = 0) {
  const box = await page.locator(selector).first().boundingBox();
  if (!box) return null;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + pad, { steps: 22 });
  return box;
}

async function clickElement(page: Page, locator: Locator) {
  const box = await locator.first().boundingBox();
  if (!box) throw new Error("click target has no box");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 24 });
  await page.waitForTimeout(240);
  await page.mouse.down();
  await page.waitForTimeout(90);
  await page.mouse.up();
  return box;
}

async function recordClip(
  browser: Browser,
  name: string,
  url: string,
  fn: (page: Page, mark: (label: string) => void) => Promise<void>,
): Promise<ClipResult> {
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
    recordVideo: { dir: RAW, size: { width: 1920, height: 1080 } },
    colorScheme: "light",
  });
  await context.addInitScript(CURSOR_INIT);
  const page = await context.newPage();
  page.setDefaultTimeout(45_000);
  const t0 = Date.now();
  const events: Marker[] = [];
  const mark = (label: string) => events.push({ label, ms: Date.now() - t0 });

  console.log(`[clip] ${name} <- ${url}`);
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForLoadState("networkidle", { timeout: 45_000 }).catch(() => {});
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    document.body.style.zoom = "1.25";
  });
  await page.waitForTimeout(350);
  await page.mouse.move(1480, 470);
  mark("ready");
  await fn(page, mark);
  await page.waitForTimeout(700);
  const video = page.video();
  await context.close();
  const tmp = await video!.path();
  const file = path.join(RAW, `${name}.webm`);
  await rename(tmp, file);
  const durationMs = Date.now() - t0;
  console.log(`[clip] ${name} ${(durationMs / 1000).toFixed(1)}s`);
  return { name, file, url, durationMs, events };
}

function fmtUsdCompact(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  if (abs >= 1e9) return `$${(value / 1e9).toFixed(1)}B`;
  if (abs >= 1e6) return `$${(value / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `$${(value / 1e3).toFixed(1)}K`;
  return `$${value.toFixed(0)}`;
}

function impactFor(liquidityUsd: number | null, size: number): number | null {
  if (!liquidityUsd || liquidityUsd <= 0) return null;
  return (size / (liquidityUsd / 2 + size)) * 100;
}

function fmtImpact(pct: number | null): string {
  if (pct === null || !Number.isFinite(pct)) return "—";
  if (pct >= 100) return ">100%";
  return `${pct.toFixed(1)}%`;
}

async function main() {
  installCleanup();
  if (!REUSE) await rm(RAW, { recursive: true, force: true });
  await mkdir(RAW, { recursive: true });
  await mkdir(WORK, { recursive: true });

  let discovery: Json;
  let summary: Json;
  let address: string;

  if (REUSE) {
    console.log("[snapshot] reusing the frozen snapshot");
    await startDemoServer();
    discovery = await getJson(`${DEMO_BASE}/api/discover`);
    summary = pickMirage(discovery);
    address = summary.address as string;
  } else {
    console.log(`[snapshot] live warm-up via ${LIVE_BASE}`);
    const liveDiscovery = await getJson(`${LIVE_BASE}/api/discover`);
    const liveFeatured = pickMirage(liveDiscovery);
    console.log(`[snapshot] featured ${liveFeatured.symbol} (${liveFeatured.address})`);
    await warmLive(liveFeatured);
    await freezeCache();
    await startDemoServer();

    discovery = await getJson(`${DEMO_BASE}/api/discover`);
    summary = pickMirage(discovery);
    address = summary.address as string;
  }
  console.log(`[snapshot] frozen board top: ${summary.symbol} ${address}`);

  const detail = await getJson(`${DEMO_BASE}/api/token/${address}`);
  const brief = await getJson(`${DEMO_BASE}/api/brief/${address}?format=json`);
  const posterRes = await fetch(`${DEMO_BASE}/api/brief/${address}?format=png`, {
    signal: AbortSignal.timeout(120_000),
  });
  if (!posterRes.ok) throw new Error(`poster failed: ${posterRes.status}`);
  await writeFile(path.join(WORK, "poster.png"), Buffer.from(await posterRes.arrayBuffer()));
  const poster = await getJson(`${DEMO_BASE}/api/brief/${address}?format=json`);

  const stats = discovery.stats as Json;
  const token = detail.detail as Json;
  const ratio = stats.totalExitDepth10Usd > 0 ? stats.totalVolume24hUsd / stats.totalExitDepth10Usd : 0;
  const coverageCents = stats.exitCoverage * 100;
  const mirageTokens = (discovery.tokens as Json[]).filter(
    (t) => t.exit.verdict === "trap" || t.exit.verdict === "thin",
  );
  const mirageVolume = mirageTokens.reduce((sum, t) => sum + (t.volume24hUsd ?? 0), 0);
  const impact10 = token.exit.slipFor10kPct as number;
  const impact50 = impactFor(token.liquidityUsd, 50_000);
  const top10 = token.holders?.top10Pct ?? null;
  const top1 = token.holders?.top1Pct ?? null;

  const existingMarkers = REUSE
    ? JSON.parse(await readFile(path.join(WORK, "markers.json"), "utf8").catch(() => "{}"))
    : null;

  const markers = {
    generatedAt: new Date().toISOString(),
    liveBase: LIVE_BASE,
    demoBase: DEMO_BASE,
    snapshotAt: discovery.dataFetchedAt,
    sample: {
      tokens: stats.tokensReturned,
      pools: stats.poolsScanned,
      flagged: stats.flagged,
      medianSlip: stats.medianSlipFor10kPct,
      over10: stats.pctTokensOver10PctSlip,
      volume: stats.totalVolume24hUsd,
      volumeLabel: fmtUsdCompact(stats.totalVolume24hUsd),
      exitDepth: stats.totalExitDepth10Usd,
      exitDepthLabel: fmtUsdCompact(stats.totalExitDepth10Usd),
      ratio,
      ratioLabel: `${Math.round(ratio)}×`,
      coverageCents,
      coverageLabel: `${coverageCents.toFixed(1)}¢`,
      mirageVolume,
      mirageVolumeLabel: fmtUsdCompact(mirageVolume),
      mirageCount: mirageTokens.length,
    },
    featured: {
      symbol: summary.symbol,
      name: summary.name,
      address,
      verdict: token.exit.verdict,
      score: token.score?.total ?? summary.score?.total ?? null,
      volume: token.volume24hUsd,
      volumeLabel: fmtUsdCompact(token.volume24hUsd),
      liquidity: token.liquidityUsd,
      liquidityLabel: fmtUsdCompact(token.liquidityUsd),
      exitDepth: token.exit.depth10PctUsd,
      exitDepthLabel: fmtUsdCompact(token.exit.depth10PctUsd),
      impact10,
      impact10Label: fmtImpact(impact10),
      impact50,
      impact50Label: fmtImpact(impact50),
      top10,
      top1,
      top10Label: top10 === null ? "—" : `${top10.toFixed(1)}%`,
      mintAuthority: token.onchain?.mintAuthority ?? null,
      freezeAuthority: token.onchain?.freezeAuthority ?? null,
      lpLockedPct: typeof token.lpLockedPct === "number" ? token.lpLockedPct : null,
      poolAgeHours: summary.poolAgeHours ?? null,
      poolName: token.topPool?.name ?? null,
      poolDex: token.topPool?.dexName ?? null,
      poster: {
        symbol: poster.symbol,
        impact10: poster.exit?.slipFor10kPct ?? null,
        top10: poster.holders?.top10Pct ?? null,
        tape: poster.volume24hUsd ?? null,
        exchange: poster.topPool?.name ?? null,
      },
    },
    clips: (existingMarkers?.clips ?? []) as ClipResult[],
  };

  if (REUSE && existingMarkers) {
    markers.sample = existingMarkers.sample;
    markers.featured = existingMarkers.featured;
  }
  await writeFile(path.join(WORK, "markers.json"), JSON.stringify(markers, null, 2));
  console.log(
    `[snapshot] ratio ${markers.sample.ratioLabel} · median ${markers.sample.medianSlip}% · ` +
      `${markers.featured.symbol} ${markers.featured.impact10Label} -> ${markers.featured.impact50Label}`,
  );

  if (PREPARE_ONLY) {
    await stopDemoServer();
    return;
  }

  const browser = await chromium.launch({ args: ["--hide-scrollbars", "--force-color-profile=srgb"] });
  const wanted = (name: string) => ONLY.length === 0 || ONLY.includes(name);
  const clips: ClipResult[] = [...(markers.clips ?? [])];
  const persist = async () => {
    const byName = new Map<string, ClipResult>();
    for (const clip of clips) byName.set(clip.name, clip);
    markers.clips = [...byName.values()];
    await writeFile(path.join(WORK, "markers.json"), JSON.stringify(markers, null, 2));
  };

  if (wanted("hero")) {
    clips.push(
      await recordClip(browser, "hero", `${DEMO_BASE}/`, async (page, mark) => {
        await page.waitForTimeout(700);
        await page.mouse.move(1330, 360, { steps: 26 });
        await page.waitForTimeout(450);
        await page.mouse.move(1120, 500, { steps: 30 });
        mark("push");
        await page.waitForTimeout(3200);
      }),
    );
    await persist();
  }

  if (wanted("stats")) {
    clips.push(
      await recordClip(browser, "stats", `${DEMO_BASE}/`, async (page, mark) => {
        await page.evaluate(() => document.querySelector(".stat-strip")?.scrollIntoView({ block: "center" }));
        await page.waitForTimeout(900);
        await scrollToSelector(page, ".stat-strip", 300, 900);
        mark("stats");
        await page.mouse.move(560, 640, { steps: 24 });
        await page.waitForTimeout(700);
        await page.mouse.move(900, 650, { steps: 20 });
        await page.waitForTimeout(450);
        await page.mouse.move(1330, 640, { steps: 24 });
        await page.waitForTimeout(1700);
      }),
    );
    await persist();
  }

  if (wanted("tape")) {
    clips.push(
      await recordClip(browser, "tape", `${DEMO_BASE}/`, async (page, mark) => {
        await scrollToSelector(page, "#the-door", 150, 1000);
        await page.waitForTimeout(500);
        await hoverElement(page, ".td-ratio .ratio");
        await page.waitForTimeout(900);
        mark("ratio");
        await page.waitForTimeout(900);
        const button = page.locator("button", { hasText: "Pull the tape" }).first();
        await clickElement(page, button);
        mark("pull");
        await page.waitForTimeout(1400);
        await page.mouse.move(1030, 620, { steps: 22 });
        mark("reveal");
        await page.waitForTimeout(3600);
      }),
    );
    await persist();
  }

  if (wanted("board")) {
    clips.push(
      await recordClip(browser, "board", `${DEMO_BASE}/`, async (page, mark) => {
        await scrollToSelector(page, "#mirage", 110, 1000);
        await page.waitForTimeout(600);
        const row = page.locator("#mirage tbody tr").first();
        const box = await row.boundingBox();
        if (box) {
          await page.mouse.move(box.x + box.width * 0.45, box.y + box.height / 2, { steps: 24 });
        }
        await page.waitForTimeout(2400);
        mark("row");
        await page.waitForTimeout(1200);
        const link = page.locator(`#mirage tbody tr a[href="/token/${address}"]`).first();
        const target = (await link.count()) ? link : page.locator("#mirage tbody tr a[href^='/token/']").first();
        await clickElement(page, target);
        mark("open");
        await page.waitForTimeout(700);
      }),
    );
    await persist();
  }

  if (wanted("token-verdict")) {
    clips.push(
      await recordClip(browser, "token-verdict", `${DEMO_BASE}/token/${address}`, async (page, mark) => {
        await page.waitForTimeout(700);
        await page.mouse.move(930, 500, { steps: 26 });
        await page.waitForTimeout(500);
        await page.mouse.move(760, 560, { steps: 22 });
        mark("verdict");
        await page.waitForTimeout(2600);
      }),
    );
    await persist();
  }

  if (wanted("token-ticket")) {
    clips.push(
      await recordClip(browser, "token-ticket", `${DEMO_BASE}/token/${address}`, async (page, mark) => {
        await scrollToSelector(page, ".sim", 170, 950);
        await page.waitForTimeout(500);
        await hoverElement(page, ".sim-input");
        await page.waitForTimeout(600);
        const preset = page.locator("button", { hasText: "$50k" }).first();
        await clickElement(page, preset);
        mark("fifty");
        await page.waitForTimeout(500);
        await hoverElement(page, ".sim");
        mark("impact");
        await page.waitForTimeout(3000);
      }),
    );
    await persist();
  }

  if (wanted("token-risk")) {
    clips.push(
      await recordClip(browser, "token-risk", `${DEMO_BASE}/token/${address}`, async (page, mark) => {
        const y = await page.evaluate(() => {
          const all = Array.from(document.querySelectorAll("h2,h3"));
          for (const node of all) {
            if (/holder concentration/i.test(node.textContent ?? "")) {
              return Math.max(0, node.getBoundingClientRect().top + window.scrollY - 180);
            }
          }
          return 1600;
        });
        await smoothScroll(page, y, 1000);
        mark("holders");
        await page.waitForTimeout(2400);
        await page.mouse.move(760, 560, { steps: 26 });
        await page.waitForTimeout(1200);
        await page.mouse.move(980, 700, { steps: 22 });
        await page.waitForTimeout(2800);
      }),
    );
    await persist();
  }

  if (wanted("poster")) {
    clips.push(
      await recordClip(browser, "poster", `${DEMO_BASE}/card/${address}`, async (page, mark) => {
        await page.waitForFunction(
          () => {
            const img = document.querySelector(".poster-stage img") as HTMLImageElement | null;
            return !!img && img.complete && img.naturalWidth > 0;
          },
          { timeout: 45_000 },
        );
        await page.waitForTimeout(400);
        const y = await page.evaluate(() => {
          const stage = document.querySelector(".poster-stage");
          return stage ? Math.max(0, stage.getBoundingClientRect().top + window.scrollY - 150) : 400;
        });
        await smoothScroll(page, y, 1100);
        mark("poster");
        await page.mouse.move(1450, 560, { steps: 26 });
        await page.waitForTimeout(2800);
        await page.mouse.move(720, 700, { steps: 24 });
        await page.waitForTimeout(1200);
      }),
    );
    await persist();
  }

  if (wanted("close")) {
    clips.push(
      await recordClip(browser, "close", `${DEMO_BASE}/`, async (page, mark) => {
        await page.mouse.move(960, 420, { steps: 20 });
        mark("close");
        await page.waitForTimeout(2200);
      }),
    );
    await persist();
  }

  await browser.close();
  await stopDemoServer();

  await persist();
  console.log(`[done] ${clips.length} clips + markers in docs/.video/`);
}

main().catch(async (err) => {
  console.error(err);
  await stopDemoServer();
  process.exit(1);
});
