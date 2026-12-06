import Link from "next/link";
import { Board } from "@/components/board";
import { TokenCard } from "@/components/token-card";
import { VerdictBadge } from "@/components/ui";
import { WatchButton } from "@/components/watch-button";
import { watchPayload } from "@/components/token-card";
import { dataMode, loadDiscoveryData } from "@/lib/providers";
import { readStore } from "@/lib/store";
import { formatImpact } from "@/lib/exit";
import { fmtPct, fmtPrice, fmtUsd, shortAddress } from "@/lib/format";
import type { DiscoveryResult, StoreFile, TokenSummary } from "@/lib/types";

export const dynamic = "force-dynamic";

export const maxDuration = 60;

function isMirage(token: TokenSummary): boolean {
  return token.exit.verdict === "trap" || token.exit.verdict === "thin";
}

export default async function HomePage() {
  const mode = dataMode();
  let result: DiscoveryResult | null = null;
  let store: StoreFile | null = null;
  let error: string | null = null;

  try {
    [result, store] = await Promise.all([loadDiscoveryData(), readStore()]);
  } catch (err) {
    error = err instanceof Error ? err.message : "Could not load market data.";
  }

  if (!result || !store) {
    return (
      <div className="shell page">
        <div className="hero">
          <div className="eyebrow">Tidepool · Solana exit intelligence</div>
          <h1>Solana&apos;s long tail is mostly unexitable.</h1>
          <p className="lede">The live feed did not load, so Tidepool is not going to invent a number for you.</p>
        </div>
        <div className="banner" data-tone="error" style={{ marginTop: 24 }}>
          <span>▲</span>
          <div>
            <strong>{error}</strong>
            <div style={{ marginTop: 6, color: "inherit", opacity: 0.85 }}>
              Retry with Refresh. If the public API is rate limited, add a Coingecko Analyst key to <code>.env.local</code> or set{" "}
              <code>TIDEPOOL_MODE=mock</code> for the clearly labelled offline fixture set.
            </div>
          </div>
        </div>
        <div style={{ marginTop: 20, display: "flex", gap: 10 }}>
          <Link className="btn btn-primary" href="/method">
            Read the method
          </Link>
          <a className="btn" href="/api/health" target="_blank" rel="noreferrer">
            Source health
          </a>
        </div>
      </div>
    );
  }

  const mirage = [...result.tokens].filter(isMirage).sort((a, b) => (b.volume24hUsd ?? 0) - (a.volume24hUsd ?? 0));
  const mirageTop = mirage.slice(0, 6);
  const mirageVolume = mirage.reduce((sum, token) => sum + (token.volume24hUsd ?? 0), 0);
  const clean = result.tokens
    .filter((token) => token.exit.verdict === "clean" || token.exit.verdict === "workable")
    .sort((a, b) => b.score.total - a.score.total)
    .slice(0, 3);
  const watched = new Set(store.watchlist.map((item) => item.address));
  const coverageCents = result.stats.exitCoverage * 100;
  const tapeMultiple = result.stats.totalExitDepth10Usd > 0 ? result.stats.totalVolume24hUsd / result.stats.totalExitDepth10Usd : 0;
  const empty = result.tokens.length === 0;
  const sampleLabel = `n=${result.stats.tokensReturned} tokens · ${result.stats.poolsScanned} pool records · data ${new Date(result.dataFetchedAt).toISOString().slice(11, 16)} UTC${result.origin === "cache" ? " (cached)" : ""}`;

  return (
    <div className="shell page">
      <section className="hero">
        <div className="eyebrow">Tidepool · Solana exit intelligence · Coingecko Long Tail</div>
        <h1>
          A $10,000 exit costs <em>{formatImpact(result.stats.medianSlipFor10kPct)}</em> on the median long-tail Solana token.
        </h1>
        <p className="lede">
          Everyone screens for price. Tidepool screens for the only thing a quoted price cannot tell you:{" "}
          <strong>can you actually get out?</strong> We read {result.stats.poolsScanned} live Solana pools from CoinGecko, model a
          $10k sell against each pool&apos;s real depth, and separate tradeable markets from volume that has nowhere to go.
          {tapeMultiple >= 2 ? (
            <>
              {" "}Today the tape runs <strong>{tapeMultiple.toFixed(0)}×</strong> the exit depth that could absorb it.
            </>
          ) : null}
        </p>
        <div className="tiny dim" style={{ marginTop: 14, display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <span>{sampleLabel} · constant-product estimate, not a quote</span>
          {result.origin === "cache" ? (
            <span className="badge" data-tone="info">
              Cached snapshot
            </span>
          ) : null}
        </div>
        <div className="hero-actions">
          <a className="btn btn-primary" href="#mirage">
            See the mirage board →
          </a>
          <Link className="btn" href="/method">
            How the $10k test works
          </Link>
          {mode === "mock" ? (
            <span className="badge" data-tone="thin">
              Mock fixtures · not market data
            </span>
          ) : null}
        </div>

        {empty ? (
          <div className="banner" style={{ marginTop: 22 }}>
            <span>▲</span>
            <div>
              <strong>No long-tail tokens passed the filters in this snapshot.</strong> The upstream returned{" "}
              {result.stats.poolsScanned} pool records but none met the depth, age and market-cap guardrails. Refresh to retry, or lower{" "}
              <code>TIDEPOOL_MIN_LIQUIDITY</code>.
            </div>
          </div>
        ) : (
        <div className="stat-strip">
          <div className="stat">
            <div className="k">Median $10k impact</div>
            <div className="v" style={{ color: result.stats.medianSlipFor10kPct > 10 ? "#fbbf24" : "#5eead4" }}>
              {formatImpact(result.stats.medianSlipFor10kPct)}
            </div>
            <div className="s">price move to sell $10k across the scanned set</div>
          </div>
          <div className="stat">
            <div className="k">Tokens over 10% impact</div>
            <div className="v">{result.stats.pctTokensOver10PctSlip}%</div>
            <div className="s">
              {result.stats.tokensReturned} tokens scored · {result.tokens.filter(isMirage).length} rated thin or trap
            </div>
          </div>
          <div className="stat">
            <div className="k">Depth per $1 traded</div>
            <div className="v">{coverageCents.toFixed(coverageCents < 10 ? 1 : 0)}¢</div>
            <div className="s">exit-able depth at -10% vs 24h volume</div>
          </div>
          <div className="stat">
            <div className="k">Volume in thin markets</div>
            <div className="v">{fmtUsd(mirageVolume, { compact: true })}</div>
            <div className="s">24h volume sitting in thin/trap tokens</div>
          </div>
        </div>
        )}

        {mode === "mock" ? (
          <div className="banner" style={{ marginTop: 18 }}>
            <span>▲</span>
            <div>
              <strong>Mock mode.</strong> Every token, pool and address below is deterministic fixture data for offline demos and tests,
              not live market data. Unset <code>TIDEPOOL_MODE</code> to return to live CoinGecko + Solana calls.
            </div>
          </div>
        ) : null}
        {result.warnings.length > 0 ? (
          <div className="banner" data-tone="info" style={{ marginTop: 14 }}>
            <span>■</span>
            <div>
              {result.warnings.slice(0, 2).map((warning) => (
                <div key={warning}>{warning}</div>
              ))}
            </div>
          </div>
        ) : null}
      </section>

      {empty ? null : <section className="section" id="mirage">
        <div className="section-head">
          <div>
            <div className="eyebrow">01 · The mirage board</div>
            <h2>Big volume, no exit.</h2>
            <p>
              These tokens printed the most 24h volume among markets where a $10k sell moves the price by double digits. The tape is real;
              the exit is not. Ranked by reported volume, not by our opinion.
            </p>
          </div>
          <span className="badge" data-tone="thin">
            {fmtUsd(mirageVolume, { compact: true })} of thin volume
          </span>
        </div>

        <div className="panel panel-tight">
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Token</th>
                  <th>Price</th>
                  <th>24h volume</th>
                  <th>Deepest pool</th>
                  <th>$10k exit impact</th>
                  <th>Depth / volume</th>
                  <th>Verdict</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {mirageTop.map((token) => {
                  const impact = token.exit.slipFor10kPct ?? 0;
                  return (
                    <tr key={token.address}>
                      <td>
                        <Link href={`/token/${token.address}`} style={{ fontWeight: 600 }}>
                          {token.symbol}
                        </Link>
                        <div className="tiny dim">{token.name}</div>
                        <div className="tiny mono" style={{ color: "var(--dim)", fontSize: 10 }}>
                          {shortAddress(token.address, 5)}
                        </div>
                      </td>
                      <td className="num">{fmtPrice(token.priceUsd)}</td>
                      <td className="num">{fmtUsd(token.volume24hUsd, { compact: true })}</td>
                      <td className="num">{fmtUsd(token.liquidityUsd, { compact: true })}</td>
                      <td className="num" style={{ color: impact >= 25 ? "#fb7185" : "#fbbf24" }}>
                        {formatImpact(impact)}
                      </td>
                      <td className="num tiny dim">
                        {token.exit.volumeCoverage === null
                          ? "—"
                          : `${(token.exit.volumeCoverage * 100).toFixed(token.exit.volumeCoverage < 0.1 ? 2 : token.exit.volumeCoverage < 1 ? 1 : 0)}¢ / $1`}
                      </td>
                      <td>
                        <VerdictBadge verdict={token.exit.verdict} />
                      </td>
                      <td>
                        <WatchButton token={watchPayload(token)} initialWatched={watched.has(token.address)} compact />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
        {mirage.length > 6 ? (
          <div className="tiny dim" style={{ marginTop: 10 }}>
            {mirage.length - 6} more thin/trap tokens in the board below. Total thin-market volume: {fmtUsd(mirageVolume)}.
          </div>
        ) : null}
      </section>}

      {clean.length > 0 ? (
        <section className="section">
          <div className="section-head">
            <div>
              <div className="eyebrow">02 · Clean exits</div>
              <h2>Where the quoted price is an exit price.</h2>
              <p>Deep pools, distributed holders, and volume that liquidity can actually absorb. These are the exceptions, not the rule.</p>
            </div>
          </div>
          <div className="card-grid">
            {clean.map((token) => (
              <TokenCard key={token.address} token={token} watched={watched.has(token.address)} />
            ))}
          </div>
        </section>
      ) : null}

      <section className="section">
        <div className="section-head">
          <div>
            <div className="eyebrow">03 · The full board</div>
            <h2>Every scanned token, scored for exit.</h2>
            <p>
              Filter by depth, risk and verdict. Exit scores blend pool depth, volume-to-depth coverage, holder distribution, pool
              redundancy and trade flow — with risk penalties applied on top.
            </p>
          </div>
          <Link className="btn btn-sm" href="/watchlist">
            Watchlist &amp; alerts →
          </Link>
        </div>
        <Board result={result} watched={[...watched]} />
      </section>

      <section className="section method">
        <div className="section-head">
          <div>
            <div className="eyebrow">04 · Method</div>
            <h2>One model, stated up front.</h2>
          </div>
        </div>
        <div className="panel">
          <p>
            For a constant-product pool, selling <code>$v</code> of a token moves the price by <code>v / (liquidity/2 + v)</code>. Tidepool
            uses each pool&apos;s USD reserve to estimate the impact of a $10,000 sell and the largest exit that stays inside a 1%, 5% or
            10% move. The 24h volume figure is then compared with that exit depth: <code>depth@-10% / volume</code>.
          </p>
          <p style={{ marginBottom: 0 }}>
            The model is an estimate, not a quote: routes split across pools, concentrated liquidity behaves differently, and a market can
            change between the snapshot and your trade. Every number carries its source and timestamp.{" "}
            <Link href="/method" style={{ color: "var(--cyan)" }}>
              Read the full method and limitations →
            </Link>
          </p>
        </div>
      </section>
    </div>
  );
}
