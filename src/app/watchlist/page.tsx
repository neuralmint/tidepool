import { WatchlistClient } from "@/components/watchlist-client";
import { dataMode } from "@/lib/providers";
import { readStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export const maxDuration = 30;

export default async function WatchlistPage() {
  const store = await readStore();
  const mode = dataMode();
  return (
    <div className="shell page">
      <div className="eyebrow">Tidepool · Watchlist</div>
      <h1 style={{ fontSize: "clamp(30px, 4vw, 44px)", letterSpacing: "-0.03em", margin: "10px 0 8px" }}>Watch the exit, not the chart.</h1>
      <p className="muted" style={{ maxWidth: 760 }}>
        Watchlisting captures price, depth, volume and risk at that moment. Every scan compares the live snapshot against that baseline and
        fires only when an exit-relevant threshold is crossed — liquidity leaving the pool matters more than a green candle.
      </p>
      <div style={{ marginTop: 24 }}>
        <WatchlistClient initial={store} mode={mode} />
      </div>
    </div>
  );
}
