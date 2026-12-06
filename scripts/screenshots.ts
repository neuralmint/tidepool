/**
 * Capture the four screenshots referenced by README.md.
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

  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.setViewportSize({ width: 1440, height: 1300 });
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(OUT, "home.png") });

  const mirage = page.locator("#mirage .panel-tight");
  await mirage.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await mirage.screenshot({ path: path.join(OUT, "mirage-board.png") });

  await page.goto(`${BASE}/token/${trap.address}`, { waitUntil: "networkidle" });
  await page.setViewportSize({ width: 1440, height: 1180 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(OUT, "token-report.png") });

  // The poster is the media artifact: save the exact server-rendered PNG,
  // not a screenshot of the page that contains it.
  const poster = await fetch(`${BASE}/api/brief/${trap.address}?format=png`);
  if (!poster.ok) throw new Error(`Poster render failed: HTTP ${poster.status}`);
  await writeFile(path.join(OUT, "share-card.png"), Buffer.from(await poster.arrayBuffer()));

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
