import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "The Method — Tidepool / The Exit Ledger",
  description: "How Tidepool estimates exitability for long-tail Solana tokens, and what the model cannot see.",
};

export default function MethodPage() {
  return (
    <div className="shell page method" style={{ maxWidth: 1060 }}>
      <div className="masthead-row" style={{ marginTop: 22 }}>
        <span>The Exit Ledger · method</span>
        <span className="red">No black box</span>
        <span>Solana long tail</span>
      </div>

      <h1
        className="hero-display"
        style={{ fontSize: "clamp(58px, 10vw, 140px)", marginTop: 24 }}
      >
        <span className="display-kicker">The arithmetic behind the accusation</span>
        <span className="display-word">
          SHOW THE<br />WORK<span className="red">.</span>
        </span>
      </h1>

      <div className="hero-deck" style={{ marginTop: 26 }}>
        <p className="lede">
          Long-tail dashboards usually rank price, volume or momentum. Those are quotes, not outcomes. Tidepool asks
          a different question — <strong>what does it cost to leave?</strong> — and prints the arithmetic at the same
          size as the claim.
        </p>
        <div className="hero-stamp">
          Estimate
          <br />
          not quote
          <small>Constant-product model · pool-level</small>
        </div>
      </div>

      <section className="section">
        <div className="section-head">
          <div>
            <div className="eyebrow">01 · The model</div>
            <h2>A $10,000 sell, priced against real depth.</h2>
          </div>
        </div>
        <div className="panel">
          <p style={{ marginTop: 0 }}>
            For a constant-product pool with USD liquidity <code>L</code>, a sell of <code>v</code> dollars moves the
            price by:
          </p>
          <div className="formula">
            impact(v) = v / (<em>L</em>/2 + v)
          </div>
          <p>
            The <code>L/2</code> term is the quote-side reserve of a balanced pool. Inverting it gives the largest exit
            that stays inside a chosen impact:
          </p>
          <div className="formula">
            depth(<em>d</em>) = d · <em>L</em> / (2 · (1 − d))
          </div>
          <p>
            Tidepool reports the impact of $10k against each token&apos;s deepest base-side pool, the exit sizes
            available at 1% / 5% / 10% impact, and the ratio of 10%-impact exit depth to 24h volume. That last ratio is
            the headline: <strong>how many dollars of depth exist per dollar printed on the tape</strong>. A low ratio
            means the tape is larger than the door.
          </p>
          <p style={{ marginBottom: 0 }}>
            The same formula powers the interactive simulator, the home-page tape/door exhibit and the shareable poster.
            Alert thresholds are separate, operator-set percentage moves. Nothing is hand-tuned per token.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <div>
            <div className="eyebrow">02 · The score</div>
            <h2>Exit Score (0–100).</h2>
          </div>
        </div>
        <div className="panel panel-tight">
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Factor</th>
                  <th>Weight</th>
                  <th>What it rewards</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Exit depth</td>
                  <td className="num">32</td>
                  <td>Larger 10%-impact exit size, log-scaled from $500 to $200k.</td>
                </tr>
                <tr>
                  <td>Volume backed by depth</td>
                  <td className="num">24</td>
                  <td>10%-impact depth relative to 24h volume; punishes mirage volume.</td>
                </tr>
                <tr>
                  <td>Holder distribution</td>
                  <td className="num">18</td>
                  <td>Lower top-10 concentration, when a holder scan is available.</td>
                </tr>
                <tr>
                  <td>Liquidity spread</td>
                  <td className="num">14</td>
                  <td>Depth spread across pools instead of one withdrawable pool.</td>
                </tr>
                <tr>
                  <td>Exit pressure</td>
                  <td className="num">12</td>
                  <td>Buy/sell balance in the last 24h; heavy sells signal crowded exits.</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <p className="tiny dim" style={{ marginTop: 10 }}>
          Missing factors lower the reported <em>coverage</em> instead of scoring zero. Structural risk flags then
          subtract up to 45 points (critical −15, warn −6, info −1.5 each, capped). The token page shows every factor,
          its input and its points.
        </p>
      </section>

      <section className="section">
        <div className="section-head">
          <div>
            <div className="eyebrow">03 · Risk rules</div>
            <h2>Deterministic flags, with provenance.</h2>
          </div>
        </div>
        <div className="panel">
          <p style={{ marginTop: 0 }}>
            The risk engine is a fixed rule set — no LLM, no vibes — and each flag records whether it came from Solana
            mint state, the pool, the market, the holder scan or the indexer:
          </p>
          <ul className="muted" style={{ lineHeight: 1.85, paddingLeft: 20 }}>
            <li>Live mint authority (critical) and live freeze authority (warn) — read from the SPL mint account via Solana RPC.</li>
            <li>Exit depth below $5k (critical) or $25k (warn); all depth in one pool (warn).</li>
            <li>Volume exceeding 10%-impact exit depth by 100× (critical) or 20× (warn) — the “mirage” rule.</li>
            <li>Top-1 holder ≥30% (critical) or ≥15% (warn); top-10 ≥65% (critical) or ≥40% (warn).</li>
            <li>LP majority-unlocked on young, small pools (warn); FDV ≥3× circulating cap (info).</li>
            <li>Non-ASCII or overlong tickers and blue-chip impersonation (info/warn).</li>
            <li>Indexer-reported token risks (RugCheck), clearly attributed.</li>
          </ul>
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <div>
            <div className="eyebrow">04 · Data sources</div>
            <h2>Where every number comes from.</h2>
          </div>
        </div>
        <div className="panel panel-tight">
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Source</th>
                  <th>Used for</th>
                  <th>Endpoint</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>CoinGecko Onchain API</td>
                  <td>Solana pools, tokens, OHLCV, trade counts, reserves</td>
                  <td className="tiny mono">/api/v3/onchain/networks/solana/*</td>
                </tr>
                <tr>
                  <td>CoinGecko Markets API</td>
                  <td>Market-cap rank, aggregate volume, ATH distance, CEX reference price</td>
                  <td className="tiny mono">/api/v3/coins/markets</td>
                </tr>
                <tr>
                  <td>Solana JSON-RPC</td>
                  <td>Mint/freeze authority, supply, decimals, top token accounts</td>
                  <td className="tiny mono">getAccountInfo · getTokenLargestAccounts</td>
                </tr>
                <tr>
                  <td>RugCheck</td>
                  <td>Labelled top holders, LP lock percentage, community risk flags</td>
                  <td className="tiny mono">/v1/tokens/&lt;mint&gt;/report</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <p className="tiny dim" style={{ marginTop: 10 }}>
          With a Coingecko Analyst/Pro key in <code>COINGECKO_API_KEY</code>, the onchain calls go to{" "}
          <code>pro-api.coingecko.com/api/v3/onchain</code> with <code>x-cg-pro-api-key</code>. Without a key they fall
          back to the keyless GeckoTerminal public API and CoinGecko&apos;s public markets endpoint. Responses are cached
          on disk with stale-while-revalidate, so a rate limit degrades to a labelled cached snapshot — never to invented
          data.
        </p>
      </section>

      <section className="section">
        <div className="section-head">
          <div>
            <div className="eyebrow">05 · Limitations</div>
            <h2>What this model cannot see.</h2>
          </div>
        </div>
        <div className="panel">
          <ul className="muted" style={{ lineHeight: 1.85, paddingLeft: 20, marginTop: 0 }}>
            <li>
              <strong>It is an estimate, not a quote.</strong> Real routes split orders across pools and tick ranges;
              concentrated liquidity does not follow x·y=k. Treat the output as a screening signal.
            </li>
            <li>
              <strong>Reserve-based depth is conservative for multi-pool tokens.</strong> The headline impact uses total
              indexed liquidity but assumes a single balanced pool; split routing could do better, and a single-pool
              exit could do worse.
            </li>
            <li>
              <strong>Holder data is a snapshot.</strong> Top-account lists can include pool vaults, and the RPC view
              cannot label them. The UI states which source produced the distribution.
            </li>
            <li>
              <strong>Discovery is a sample, not the universe.</strong> It reads trending, newest and top-volume Solana
              pools. Tokens below the depth floor or above the market-cap ceiling are intentionally excluded; the sample
              size is printed on every page.
            </li>
            <li>
              <strong>Upstream can throttle.</strong> Public RPC and the keyless DEX API are rate limited. Cached values
              are timestamped and marked as cached; a failed refresh never silently substitutes fixtures.
            </li>
            <li>
              <strong>Mock mode is synthetic.</strong> When <code>TIDEPOOL_MODE=mock</code>, every address and number is
              a deterministic fixture, labelled in the header, the page and the API response.
            </li>
          </ul>
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <div>
            <div className="eyebrow">06 · Reproducibility</div>
            <h2>Run it. Test it. Check the math.</h2>
          </div>
        </div>
        <div className="panel">
          <p style={{ marginTop: 0 }}>
            <code>npm install &amp;&amp; npm run dev</code> starts the app. <code>npm test</code> runs the deterministic
            suite for the exit math, scoring, risk rules, alert engine and mock fixtures.{" "}
            <code>npm run build</code> produces the production build.
          </p>
          <p style={{ marginBottom: 0 }}>
            Attribution: DEX, pool and market data by{" "}
            <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer" style={{ color: "var(--red)", textDecoration: "underline" }}>
              CoinGecko
            </a>
            . Onchain reads via the Solana public JSON-RPC endpoint. Holder labels and indexer risks by RugCheck. Tidepool
            is an independent hackathon project, not affiliated with CoinGecko.
          </p>
        </div>
        <div style={{ marginTop: 22, display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link className="btn btn-primary" href="/">
            ← Back to the ledger
          </Link>
          <a className="btn" href="/api/health" target="_blank" rel="noreferrer">
            Source health
          </a>
        </div>
      </section>
    </div>
  );
}
