import Link from "next/link";
import { Board } from "@/components/board";
import { TapeDoor } from "@/components/tape-door";
import { TokenCard } from "@/components/token-card";
import { VerdictBadge } from "@/components/ui";
import { WatchButton } from "@/components/watch-button";
import { watchPayload } from "@/components/token-card";
import { dataMode, loadDiscoveryData } from "@/lib/providers";
import { readStore } from "@/lib/store";
import { formatImpact } from "@/lib/exit";
import { fmtPrice, fmtUsd, shortAddress } from "@/lib/format";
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
        <section className="hero">
          <div className="masthead-row">
            <span>The Exit Ledger</span>
            <span className="red">No. 001</span>
            <span>Solana · long tail</span>
          </div>
          <h1 className="hero-display">
            <span className="display-kicker">Tidepool · the $10,000 exit test</span>
            <span className="display-word">
              NO<br />FEED<span className="red">.</span>
            </span>
          </h1>
          <div className="hero-deck">
            <p className="lede">
              The live tape did not load. Tidepool will not invent a number to fill the space. That is the whole
              editorial policy: <strong>a quote is not a door</strong>.
            </p>
            <div className="hero-stamp">
              No data
              <small>Estimate not manufactured</small>
            </div>
          </div>
          <div className="banner" data-tone="error" style={{ marginTop: 24 }}>
            <span>▲</span>
            <div>
              <strong>{error}</strong>
              <div style={{ marginTop: 6, opacity: 0.9 }}>
                Retry with Reload. If the public API is rate limited, add a Coingecko Analyst key to{" "}
                <code>.env.local</code> or set <code>TIDEPOOL_MODE=mock</code> for the clearly labelled offline
                fixture set.
              </div>
            </div>
          </div>
          <div style={{ marginTop: 20, display: "flex", gap: 10, flexWrap: "wrap" }}>
            <Link className="btn btn-primary" href="/method">
              Read the method
            </Link>
            <a className="btn" href="/api/health" target="_blank" rel="noreferrer">
              Source health
            </a>
          </div>
        </section>
      </div>
    );
  }

  const mirage = [...result.tokens].filter(isMirage).sort((a, b) => (b.volume24hUsd ?? 0) - (a.volume24hUsd ?? 0));
  const mirageTop = mirage.slice(0, 8);
  const mirageVolume = mirage.reduce((sum, token) => sum + (token.volume24hUsd ?? 0), 0);
  const clean = result.tokens
    .filter((token) => token.exit.verdict === "clean" || token.exit.verdict === "workable")
    .sort((a, b) => b.score.total - a.score.total)
    .slice(0, 4);
  const watched = new Set(store.watchlist.map((item) => item.address));
  const coverageCents = result.stats.exitCoverage * 100;
  const tapeMultiple =
    result.stats.totalExitDepth10Usd > 0 ? result.stats.totalVolume24hUsd / result.stats.totalExitDepth10Usd : 0;
  const empty = result.tokens.length === 0;
  const stampDate = new Date(result.dataFetchedAt).toISOString().slice(0, 10);
  const stampTime = new Date(result.dataFetchedAt).toISOString().slice(11, 16);
  const sampleLabel = `SAMPLE n=${result.stats.tokensReturned} · ${result.stats.poolsScanned} POOL RECORDS · ${stampDate} ${stampTime} UTC${
    result.origin === "cache" ? " · CACHED SNAPSHOT" : ""
  } · CONSTANT-PRODUCT ESTIMATE, NOT A QUOTE`;

  return (
    <div className="shell page">
      <section className="hero">
        <div className="masthead-row">
          <span>The Exit Ledger · No. 001</span>
          <span className="red">Solana long tail · $10k sell test</span>
          <span>{stampDate}</span>
        </div>

        <h1 className="hero-display">
          <span className="display-kicker">Solana&apos;s long tail is</span>
          <span className="display-word">
            UNEXIT<span className="red">ABLE.</span>
          </span>
        </h1>

        <div className="hero-deck">
          <p className="lede">
            A <strong>$10,000 sell</strong> moves the median long-tail token by{" "}
            <strong>{formatImpact(result.stats.medianSlipFor10kPct)}</strong>. The tape printed{" "}
            {fmtUsd(result.stats.totalVolume24hUsd, { compact: true })} in 24 hours against{" "}
            {fmtUsd(result.stats.totalExitDepth10Usd, { compact: true })} of exit depth at a 10% move.{" "}
            <span className="red-mark">The price is a promise. The exit is the fact.</span>
          </p>
          <div className="hero-stamp">
            The tape is
            <br />
            not the door
            <small>
              {result.stats.pctTokensOver10PctSlip}% of scored tokens move &gt;10% on a $10k sell
            </small>
          </div>
        </div>

        <div className="sample-line">
          <span>{sampleLabel}</span>
          {result.origin === "cache" ? <span className="badge" data-tone="info">Cached</span> : null}
          {mode === "mock" ? <span className="badge" data-tone="trap">Mock fixtures</span> : null}
        </div>

        <div className="hero-actions">
          <a className="btn btn-primary" href="#mirage">
            Read the evidence ↓
          </a>
          <Link className="btn" href="/method">
            How the $10k test works
          </Link>
          <a className="btn" href="#the-door">
            Pull the tape
          </a>
        </div>

        {mode === "mock" ? (
          <div className="banner" data-tone="error" style={{ marginTop: 20 }}>
            <span>■</span>
            <div>
              <strong>MOCK FIXTURES — NOT MARKET DATA.</strong> Every token, pool and address below is deterministic
              fixture data for offline demos and tests. Unset <code>TIDEPOOL_MODE</code> to return to live CoinGecko +
              Solana calls.
            </div>
          </div>
        ) : null}

        {empty ? (
          <div className="banner" style={{ marginTop: 20 }}>
            <span>▲</span>
            <div>
              <strong>No long-tail tokens passed the filters in this snapshot.</strong> The upstream returned{" "}
              {result.stats.poolsScanned} pool records but none met the depth, age and market-cap guardrails. Refresh
              to retry, or lower <code>TIDEPOOL_MIN_LIQUIDITY</code>.
            </div>
          </div>
        ) : (
          <div className="stat-strip">
            <div className="stat">
              <div className="k">Median $10k impact</div>
              <div className="v" style={{ color: "var(--red)" }}>
                {formatImpact(result.stats.medianSlipFor10kPct)}
              </div>
              <div className="s">price move to sell $10k across the scanned set</div>
            </div>
            <div className="stat">
              <div className="k">Tokens over 10%</div>
              <div className="v">{result.stats.pctTokensOver10PctSlip}%</div>
              <div className="s">
                {result.stats.tokensReturned} tokens scored · {result.tokens.filter(isMirage).length} rated thin or trap
              </div>
            </div>
            <div className="stat">
              <div className="k">Depth per $1 traded</div>
              <div className="v" style={{ color: coverageCents < 5 ? "var(--red)" : "var(--ink)" }}>
                {coverageCents.toFixed(coverageCents < 10 ? 1 : 0)}¢
              </div>
              <div className="s">exit-able depth at −10% vs 24h volume</div>
            </div>
            <div className="stat">
              <div className="k">Volume in thin markets</div>
              <div className="v">{fmtUsd(mirageVolume, { compact: true })}</div>
              <div className="s">24h volume sitting in thin/trap tokens</div>
            </div>
          </div>
        )}

        {result.warnings.length > 0 ? (
          <div className="banner" data-tone="info" style={{ marginTop: 16 }}>
            <span>■</span>
            <div>
              {result.warnings.slice(0, 2).map((warning) => (
                <div key={warning}>{warning}</div>
              ))}
            </div>
          </div>
        ) : null}
      </section>

      {empty ? null : (
        <div id="the-door">
          <TapeDoor
            volume24hUsd={result.stats.totalVolume24hUsd}
            exitDepth10Usd={result.stats.totalExitDepth10Usd}
            ratio={tapeMultiple}
            sampleSize={result.stats.tokensReturned}
          />
        </div>
      )}

      {empty ? null : (
        <section className="section" id="mirage">
          <div className="section-head">
            <div>
              <div className="eyebrow">02 · The evidence</div>
              <h2>Big tape. No door.</h2>
              <p>
                These tokens printed the most 24h volume among markets where a $10k sell moves the price by double
                digits. Ranked by reported volume, not by our opinion. The tape is real. The exit is the missing part.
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
                    <th>No.</th>
                    <th>Token</th>
                    <th>Price</th>
                    <th>24h tape</th>
                    <th>Deepest pool</th>
                    <th>$10k exit</th>
                    <th>Door / tape</th>
                    <th>Verdict</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {mirageTop.map((token, index) => {
                    const impact = token.exit.slipFor10kPct ?? 0;
                    const coverage = token.exit.volumeCoverage;
                    const width = coverage === null ? 0 : Math.max(1.5, Math.min(100, coverage * 100));
                    const coverageText =
                      coverage === null
                        ? "—"
                        : `${(coverage * 100).toFixed(coverage < 0.1 ? 2 : coverage < 1 ? 1 : 0)}¢ / $1`;
                    return (
                      <tr key={token.address}>
                        <td className="mono dim">{String(index + 1).padStart(2, "0")}</td>
                        <td>
                          <Link href={`/token/${token.address}`} style={{ fontWeight: 700 }}>
                            {token.symbol}
                          </Link>
                          <div className="tiny dim">{token.name}</div>
                          <div className="tiny mono" style={{ color: "var(--dim)", fontSize: 9 }}>
                            {shortAddress(token.address, 5)}
                          </div>
                          {token.exit.verdict === "trap" || token.exit.verdict === "thin" ? (
                            <span className="redact-tag">Exit redacted</span>
                          ) : null}
                        </td>
                        <td className="num">{fmtPrice(token.priceUsd)}</td>
                        <td className="num">{fmtUsd(token.volume24hUsd, { compact: true })}</td>
                        <td className="num">{fmtUsd(token.liquidityUsd, { compact: true })}</td>
                        <td className="num" style={{ color: "var(--red)", fontWeight: 700 }}>
                          {formatImpact(impact)}
                        </td>
                        <td style={{ minWidth: 120 }}>
                          <div className="bar" style={{ height: 8 }} title={`${coverageText} of exit depth per $1 traded`}>
                            <span style={{ width: `${width}%` }} />
                          </div>
                          <div className="tiny mono" style={{ marginTop: 3, color: "var(--muted)" }}>
                            {coverageText}
                          </div>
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
          <div className="tiny dim" style={{ marginTop: 10 }}>
            {mirage.length > mirageTop.length
              ? `${mirage.length - mirageTop.length} more thin/trap tokens in the full board below. `
              : ""}
            Total thin-market volume: {fmtUsd(mirageVolume)}. Door/tape bar is linear: full width = $1 of depth per
            $1 traded.
          </div>
        </section>
      )}

      {clean.length > 0 ? (
        <section className="section">
          <div className="section-head">
            <div>
              <div className="eyebrow">03 · The exceptions</div>
              <h2>Where the quote is a door.</h2>
              <p>
                Deep pools, distributed holders, and volume that liquidity can absorb. These are the tokens that
                survive the same test. They are the exception, not the rule.
              </p>
            </div>
          </div>
          <div className="panel panel-tight">
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Token</th>
                    <th>Exit score</th>
                    <th>$10k exit</th>
                    <th>Depth @ −10%</th>
                    <th>24h tape</th>
                    <th>Pools</th>
                    <th>Verdict</th>
                  </tr>
                </thead>
                <tbody>
                  {clean.map((token) => (
                    <tr key={token.address}>
                      <td>
                        <Link href={`/token/${token.address}`} style={{ fontWeight: 700 }}>
                          {token.symbol}
                        </Link>
                        <div className="tiny dim">{token.name}</div>
                      </td>
                      <td className="num">{token.score.total}/100</td>
                      <td className="num" style={{ fontWeight: 700 }}>
                        {formatImpact(token.exit.slipFor10kPct)}
                      </td>
                      <td className="num">{fmtUsd(token.exit.depth10PctUsd, { compact: true })}</td>
                      <td className="num">{fmtUsd(token.volume24hUsd, { compact: true })}</td>
                      <td className="num">{token.poolCount}</td>
                      <td>
                        <VerdictBadge verdict={token.exit.verdict} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      ) : null}

      <section className="section">
        <div className="section-head">
          <div>
            <div className="eyebrow">04 · The full ledger</div>
            <h2>Every token, on the record.</h2>
            <p>
              Filter by depth, risk and verdict. Exit scores blend pool depth, volume-to-depth coverage, holder
              distribution, pool redundancy and trade flow — with risk penalties applied on top.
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
            <div className="eyebrow">05 · The arithmetic</div>
            <h2>One model, stated up front.</h2>
          </div>
        </div>
        <div className="detail-grid">
          <div className="panel">
            <p style={{ marginTop: 0 }}>
              For a constant-product pool, selling <code>$v</code> moves the price by{" "}
              <code>v / (liquidity/2 + v)</code>. Tidepool uses each pool&apos;s USD reserve to estimate the impact of
              a $10,000 sell and the largest exit that stays inside a 1%, 5% or 10% move. Reported 24h volume is then
              compared with that exit depth: <code>depth@−10% / volume</code>.
            </p>
            <p style={{ marginBottom: 0 }}>
              The model is an estimate, not a quote: routes split across pools, concentrated liquidity behaves
              differently, and a market can change between the snapshot and your trade. Every number carries its
              source and timestamp.{" "}
              <Link href="/method" style={{ color: "var(--red)", textDecoration: "underline" }}>
                Read the full method and limitations →
              </Link>
            </p>
          </div>
          <div className="ticket">
            <div className="ticket-row">
              <span>IMPACT($10K)</span>
              <span>{formatImpact(result.stats.medianSlipFor10kPct)}</span>
            </div>
            <div className="ticket-row">
              <span>DEPTH PER $1</span>
              <span>{coverageCents.toFixed(coverageCents < 10 ? 1 : 0)}¢</span>
            </div>
            <div className="ticket-row">
              <span>TAPE / DOOR</span>
              <span>{tapeMultiple > 0 ? `${tapeMultiple.toFixed(0)}×` : "—"}</span>
            </div>
            <div className="ticket-row">
              <span>SAMPLE</span>
              <span>n={result.stats.tokensReturned}</span>
            </div>
            <div className="ticket-row">
              <span>FETCHED</span>
              <span>{stampTime} UTC</span>
            </div>
            <div style={{ marginTop: 8, fontFamily: "var(--sans)", fontSize: 11, lineHeight: 1.4 }}>
              <strong>A quote is not a door.</strong> This receipt is the argument in five lines.
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
