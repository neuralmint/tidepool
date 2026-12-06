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
      <div className="masthead-row" style={{ marginTop: 22 }}>
        <span>The Exit Ledger · watchlist</span>
        <span className="red">Exit-relevant alerts only</span>
        <span>Baselines, not vibes</span>
      </div>

      <h1 className="hero-display" style={{ fontSize: "clamp(54px, 9vw, 124px)", marginTop: 26 }}>
        <span className="display-kicker">Watch the door, not the candle</span>
        <span className="display-word">
          THE<br />WATCH<span className="red">LIST.</span>
        </span>
      </h1>

      <div className="hero-deck" style={{ marginTop: 24 }}>
        <p className="lede">
          Watchlisting captures price, depth, volume and risk at that moment. Every scan compares the live snapshot
          against that baseline and fires when an <strong>exit-relevant threshold</strong> is crossed — liquidity
          leaving the pool matters more than a green candle.
        </p>
        <div className="hero-stamp">
          Receipts
          <br />
          kept
          <small>Local JSON store · exportable</small>
        </div>
      </div>

      <div style={{ marginTop: 30 }}>
        <WatchlistClient initial={store} mode={mode} />
      </div>
    </div>
  );
}
