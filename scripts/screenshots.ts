/**
 * Capture the screenshots referenced by README.md.
 * Requires a running server (default http://localhost:3100):
 *
 *   npm run start -- --port 3100 &
 *   npm run screenshots
 */
import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const BASE = process.env.BASE_URL ?? "http://localhost:3100";
const OUT = path.join(process.cwd(), "docs", "screenshots");

async function main() {
  await mkdir(OUT, { recursive: true });
  const discovery = await (await fetch(`${BASE}/api/discover`)).json();
  if (!discovery.tokens?.length) throw new Error("Discovery returned no tokens");

  const ranked = [...discovery.tokens].sort((a: { exit: { verdict: string } }, b: { exit: { verdict: string } }) => {
    const weight = (verdict: string) => (verdict === "trap" ? 0 : verdict === "thin" ? 1 : 2);
    return weight(a.exit.verdict) - weight(b.exit.verdict);
  });
  const trap = ranked[0];

  // Seed a realistic watchlist (the same call the UI makes) without resetting
  // baselines on every capture — that would erase the alert history.
  const store = await (await fetch(`${BASE}/api/watchlist`)).json();
  if ((store.watchlist?.length ?? 0) < 3) {
    for (const token of ranked.slice(0, 3)) {
      await fetch(`${BASE}/api/watchlist`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "add",
          token: {
            ...token,
            score: token.score.total,
            top10Pct: token.holderScan?.top10Pct ?? null,
            poolAddress: token.topPool?.address ?? null,
          },
        }),
      });
    }
  }

  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(700);

  await page.screenshot({ path: path.join(OUT, "home.png"), clip: { x: 0, y: 0, width: 1440, height: 1120 } });

  const mirage = page.locator("#mirage .panel-tight");
  await mirage.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await mirage.screenshot({ path: path.join(OUT, "mirage-board.png") });

  await page.goto(`${BASE}/token/${trap.address}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(OUT, "token-report.png"), clip: { x: 0, y: 0, width: 1440, height: 1180 } });

  const simulator = page.locator("section.panel", { hasText: "Size the exit" }).first();
  await simulator.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await simulator.screenshot({ path: path.join(OUT, "slippage-simulator.png") });

  await page.goto(`${BASE}/card/${trap.address}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(OUT, "share-card.png"), clip: { x: 0, y: 0, width: 1440, height: 1100 } });

  await page.goto(`${BASE}/watchlist`, { waitUntil: "networkidle" });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT, "watchlist.png"), clip: { x: 0, y: 0, width: 1440, height: 1100 } });

  await browser.close();
  if (errors.length > 0) {
    await writeFile(path.join(OUT, "errors.log"), errors.join("\n"), "utf8");
    throw new Error(`Page errors: ${errors.join(" | ")}`);
  }
  console.log(`Screenshots written to ${OUT}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
