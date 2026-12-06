/**
 * Warm the disk cache so the demo runs fast and survives a transient rate
 * limit. Run against the live pipeline (uses .env.local key when present):
 *
 *   npm run warm
 */
import { loadDiscoveryData } from "@/lib/providers";
import { loadTokenDetail } from "@/lib/detail";
import { briefPng } from "@/lib/brief";

async function main() {
  const top = Number(process.env.WARM_TOP ?? 6);
  console.log("Tidepool warm-up: discovery…");
  const discovery = await loadDiscoveryData();
  console.log(
    `  ${discovery.stats.tokensReturned} tokens from ${discovery.stats.poolsScanned} pools · median $10k slip ${discovery.stats.medianSlipFor10kPct}%`,
  );

  const chosen = discovery.tokens.slice(0, Math.max(1, top));
  for (const token of chosen) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const started = Date.now();
        const { detail, warnings } = await loadTokenDetail(token.address);
        const png = await briefPng(detail);
        console.log(
          `  ${detail.symbol.padEnd(10)} ${String(Date.now() - started).padStart(5)}ms · ${detail.exit.verdict.padEnd(9)} · card ${(png.length / 1024).toFixed(0)}KB${
            warnings.length ? ` · ${warnings.length} warnings` : ""
          }`,
        );
        break;
      } catch (err) {
        const message = err instanceof Error ? err.message : "failed";
        if (attempt === 0 && /temporarily|429|rate/i.test(message)) {
          console.warn(`  ${token.symbol}: ${message} — retrying once after 4s`);
          await new Promise((resolve) => setTimeout(resolve, 4000));
          continue;
        }
        console.warn(`  ${token.symbol}: ${message}`);
        break;
      }
    }
  }
  console.log("Done. Cached responses live under data/cache (gitignored).");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
