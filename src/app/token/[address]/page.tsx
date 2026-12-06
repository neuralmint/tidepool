import Link from "next/link";
import { notFound } from "next/navigation";
import { DetailActions, CopyButton } from "@/components/detail-actions";
import { PriceChart } from "@/components/price-chart";
import { DataAttribution } from "@/components/data-attribution";
import { SlippageSimulator } from "@/components/slippage-sim";
import { watchPayload } from "@/components/token-card";
import { Bar, Delta, RiskBadge, ScoreRing, TokenAvatar, VerdictBadge } from "@/components/ui";
import { VERDICT_COPY, VERDICT_LABEL, formatImpact } from "@/lib/exit";
import { fmtAge, fmtCompact, fmtPct, fmtPrice, fmtRelative, fmtUsd, shortAddress } from "@/lib/format";
import { loadTokenData } from "@/lib/providers";
import { readStore } from "@/lib/store";
import type { TokenDetail } from "@/lib/types";

export const dynamic = "force-dynamic";

export const maxDuration = 60;

export default async function TokenPage({ params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  let detail: TokenDetail;
  let warnings: string[];
  let sources: Awaited<ReturnType<typeof loadTokenData>>["sources"];
  try {
    const bundle = await loadTokenData(address);
    detail = bundle.detail;
    warnings = bundle.warnings;
    sources = bundle.sources;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Token lookup failed.";
    return (
      <div className="shell page">
        <Link href="/" className="btn btn-sm">
          ← Back to the board
        </Link>
        <div className="banner" data-tone="error" style={{ marginTop: 20 }}>
          <span>▲</span>
          <div>
            <strong>{message}</strong>
            <div style={{ marginTop: 6, opacity: 0.85 }}>
              Public endpoints are rate limited. Retry shortly, add a Coingecko key, or use mock mode for the offline demo.
            </div>
          </div>
        </div>
        <div style={{ marginTop: 18 }}>
          <a className="btn" href={`/api/token/${address}`} target="_blank" rel="noreferrer">
            Inspect API response
          </a>
        </div>
      </div>
    );
  }

  if (!detail) notFound();
  const store = await readStore();
  const watched = store.watchlist.some((item) => item.address === detail.address);
  const slip = detail.exit.slipFor10kPct;
  const verdictColor = detail.exit.verdict === "clean" ? "#5eead4" : detail.exit.verdict === "workable" ? "#a3e635" : detail.exit.verdict === "thin" ? "#fbbf24" : "#fb7185";
  const holders = detail.holders;
  const top1 = holders?.top1Pct ?? 0;
  const top10 = holders?.top10Pct ?? 0;
  const rest = Math.max(0, 100 - top10);
  const supply = detail.onchain?.supply ?? null;
  const cg = detail.coingecko;

  return (
    <div className="shell page">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <Link href="/" className="btn btn-sm btn-ghost">
          ← The Exit Report
        </Link>
        <span className="tiny dim">
          Snapshot {fmtRelative(detail.fetchedAt)} · {detail.origin === "cache" ? "cached upstream snapshot" : detail.origin === "mock" ? "mock fixtures" : "live upstreams"} · estimate: constant product
        </span>
      </div>

      <div className="token-head" style={{ marginTop: 18 }}>
        <TokenAvatar symbol={detail.symbol} imageUrl={detail.imageUrl} />
        <div>
          <h1>
            {detail.name} <span className="dim">{detail.symbol}</span>
          </h1>
          <div className="sub">
            <span className="mono">{shortAddress(detail.address, 6)}</span>
            <CopyButton text={detail.address} label="copy mint" />
            <a href={`https://solscan.io/token/${detail.address}`} target="_blank" rel="noreferrer" className="dim">
              Solscan ↗
            </a>
            <a href={`https://www.geckoterminal.com/solana/pools/${detail.topPool.address}`} target="_blank" rel="noreferrer" className="dim">
              GeckoTerminal ↗
            </a>
            {detail.coingeckoId ? (
              <a href={`https://www.coingecko.com/en/coins/${detail.coingeckoId}`} target="_blank" rel="noreferrer" className="dim">
                CoinGecko ↗
              </a>
            ) : null}
          </div>
        </div>
        <div className="actions">
          <DetailActions token={watchPayload(detail)} watched={watched} />
        </div>
      </div>

      <div className="detail-grid" style={{ marginTop: 22 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <section className="verdict-card">
            <div style={{ display: "flex", justifyContent: "space-between", gap: 16, alignItems: "flex-start", flexWrap: "wrap" }}>
              <div style={{ flex: 1, minWidth: 240 }}>
                <div className="eyebrow">The $10,000 exit test</div>
                <div className="verdict" style={{ color: verdictColor }}>
                  {VERDICT_LABEL[detail.exit.verdict]}
                </div>
                <div className="impact">
                  A $10k sell moves this market <b>{formatImpact(slip)}</b>. {VERDICT_COPY[detail.exit.verdict]}
                </div>
              </div>
              <div style={{ display: "flex", gap: 18, alignItems: "center" }}>
                <ScoreRing total={detail.score.total} size={76} />
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <VerdictBadge verdict={detail.exit.verdict} />
                  <RiskBadge level={detail.riskLevel} />
                </div>
              </div>
            </div>

            <div className="kv-grid">
              <div className="kv">
                <div className="k">Price</div>
                <div className="v">{fmtPrice(detail.priceUsd)}</div>
              </div>
              <div className="kv">
                <div className="k">24h change</div>
                <div className="v">
                  <Delta value={detail.change.h24} />
                </div>
              </div>
              <div className="kv">
                <div className="k">Deepest pool depth</div>
                <div className="v">{fmtUsd(detail.liquidityUsd)}</div>
              </div>
              <div className="kv">
                <div className="k">24h volume</div>
                <div className="v">{fmtUsd(detail.volume24hUsd)}</div>
              </div>
              <div className="kv">
                <div className="k">Exit depth @ -10%</div>
                <div className="v">{fmtUsd(detail.exit.depth10PctUsd, { compact: false })}</div>
              </div>
              <div className="kv">
                <div className="k">Top 10 hold</div>
                <div className="v">{holders ? `${top10.toFixed(1)}%` : "—"}</div>
              </div>
              <div className="kv">
                <div className="k">Pools</div>
                <div className="v">{detail.pools.length}</div>
              </div>
              <div className="kv">
                <div className="k">Pool age</div>
                <div className="v">{fmtAge(detail.poolAgeHours)}</div>
              </div>
            </div>
          </section>

          <section className="panel panel-tight">
            <div className="panel-head">
              <h3>Price, last 48 hours</h3>
              <span className="hint">{detail.topPool.dexName} · deepest pool · {detail.topPool.name}</span>
            </div>
            <div style={{ padding: "8px 10px 2px" }}>
              <PriceChart candles={detail.ohlcv} />
            </div>
          </section>

          <section className="panel">
            <div className="panel-head" style={{ padding: "0 0 12px", borderBottom: "1px solid var(--line)", marginBottom: 6 }}>
              <h3>Why this score</h3>
              <span className="hint">coverage {Math.round(detail.score.coverage * 100)}% of factors scored</span>
            </div>
            {detail.score.factors.map((factor) => (
              <div key={factor.key} className="factor">
                <div className="fl">{factor.label}</div>
                <Bar ratio={factor.ratio} color={factor.ratio < 0.3 ? "#fb7185" : factor.ratio < 0.6 ? "#fbbf24" : "#5eead4"} />
                <div className="fv">{factor.points.toFixed(1)}</div>
                <div className="fd">{factor.detail}</div>
              </div>
            ))}
            <div className="tiny dim" style={{ marginTop: 10 }}>
              Risk penalty applied: −{detail.score.penalty} points. Missing factors reduce coverage instead of scoring zero.
            </div>
          </section>

          <section className="panel panel-tight">
            <div className="panel-head">
              <h3>Pools holding this token</h3>
              <span className="hint">{detail.pools.length} indexed</span>
            </div>
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Pool</th>
                    <th>DEX</th>
                    <th>Depth</th>
                    <th>24h vol</th>
                    <th>Created</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.pools.map((pool) => (
                    <tr key={pool.address}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{pool.name}</div>
                        <div className="tiny dim mono">{shortAddress(pool.address, 5)}</div>
                      </td>
                      <td>{pool.dexName}</td>
                      <td className="num">{fmtUsd(pool.liquidityUsd)}</td>
                      <td className="num">{fmtUsd(pool.volume24hUsd)}</td>
                      <td className="tiny dim">{pool.createdAt ? new Date(pool.createdAt).toISOString().slice(0, 10) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel">
            <div className="panel-head" style={{ padding: "0 0 12px", borderBottom: "1px solid var(--line)", marginBottom: 12 }}>
              <h3>Holder concentration</h3>
              <span className="hint">{holders ? `source: ${holders.source === "solana-rpc" ? "Solana RPC" : "RugCheck indexer"} · ${fmtRelative(holders.asOf)}` : "not measured"}</span>
            </div>
            {holders ? (
              <>
                <div style={{ display: "flex", height: 10, borderRadius: 999, overflow: "hidden", background: "rgba(148,190,220,0.12)", marginBottom: 10 }}>
                  <span style={{ width: `${top1}%`, background: "#fb7185" }} title={`Top holder ${top1.toFixed(1)}%`} />
                  <span style={{ width: `${Math.max(0, top10 - top1)}%`, background: "#fbbf24" }} title={`Top 2-10 ${(top10 - top1).toFixed(1)}%`} />
                  <span style={{ width: `${rest}%`, background: "rgba(94,234,212,0.4)" }} title={`Everyone else ${rest.toFixed(1)}%`} />
                </div>
                <div style={{ display: "flex", gap: 18, flexWrap: "wrap", marginBottom: 12 }}>
                  <span className="tiny"><span style={{ color: "#fb7185" }}>■</span> top 1 · {top1.toFixed(1)}%</span>
                  <span className="tiny"><span style={{ color: "#fbbf24" }}>■</span> top 2–10 · {(top10 - top1).toFixed(1)}%</span>
                  <span className="tiny"><span style={{ color: "rgba(94,234,212,0.7)" }}>■</span> rest · {rest.toFixed(1)}%</span>
                  {holders.totalHolders !== null ? <span className="tiny dim">{holders.totalHolders.toLocaleString("en-US")} holders</span> : null}
                </div>
                <div className="table-wrap">
                  <table className="data">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Account</th>
                        <th>Share</th>
                        <th>Tokens</th>
                        <th>Note</th>
                      </tr>
                    </thead>
                    <tbody>
                      {holders.top.slice(0, 8).map((holder, index) => (
                        <tr key={`${holder.address}-${index}`}>
                          <td className="dim">{index + 1}</td>
                          <td className="mono tiny">{shortAddress(holder.address, 6)}</td>
                          <td className="num">{holder.pct.toFixed(2)}%</td>
                          <td className="num tiny">{holder.uiAmount === null ? "—" : fmtCompact(holder.uiAmount)}</td>
                          <td className="tiny dim">{holder.insider ? "flagged insider" : holder.owner ? shortAddress(holder.owner, 4) : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="tiny dim" style={{ marginBottom: 0, marginTop: 10 }}>
                  Top-20 accounts from {holders.label}. Liquidity pools can appear as holders on raw RPC reads; the indexer view labels known
                  accounts. Concentration is a structural signal, not proof of intent.
                </p>
              </>
            ) : (
              <div className="empty" style={{ padding: 24 }}>
                <h3>Holder scan unavailable</h3>
                <p>Public Solana RPC and the indexer did not answer. Pool depth and risk flags above are unaffected.</p>
              </div>
            )}
          </section>

          <section className="panel">
            <div className="panel-head" style={{ padding: "0 0 12px", borderBottom: "1px solid var(--line)", marginBottom: 12 }}>
              <h3>CoinGecko market reference</h3>
              <span className="hint">off-chain context</span>
            </div>
            {cg ? (
              <div className="kv-grid" style={{ marginTop: 0, paddingTop: 0, borderTop: 0 }}>
                <div className="kv">
                  <div className="k">Market cap rank</div>
                  <div className="v">{cg.marketCapRank === null ? "unranked" : `#${cg.marketCapRank.toLocaleString("en-US")}`}</div>
                </div>
                <div className="kv">
                  <div className="k">Market cap</div>
                  <div className="v">{fmtUsd(cg.marketCap)}</div>
                </div>
                <div className="kv">
                  <div className="k">CoinGecko price</div>
                  <div className="v">{fmtPrice(cg.priceUsd)}</div>
                </div>
                <div className="kv">
                  <div className="k">DEX vs CoinGecko</div>
                  <div className="v">
                    <Delta value={cg.dexPremiumPct}>{fmtPct(cg.dexPremiumPct, 2)}</Delta>
                  </div>
                </div>
                <div className="kv">
                  <div className="k">From ATH</div>
                  <div className="v">
                    <Delta value={cg.athChangePct}>{fmtPct(cg.athChangePct, 0)}</Delta>
                  </div>
                </div>
                <div className="kv">
                  <div className="k">Aggregate 24h vol</div>
                  <div className="v">{fmtUsd(cg.totalVolume)}</div>
                </div>
              </div>
            ) : (
              <p className="muted" style={{ margin: 0 }}>
                Not listed on CoinGecko&apos;s market API yet — normal for long-tail launches. DEX price, depth and volume are still sourced
                from CoinGecko&apos;s onchain data; only the cross-market reference is missing.
              </p>
            )}
            <p className="tiny dim" style={{ marginBottom: 0, marginTop: 12 }}>
              A large gap between the DEX print and CoinGecko&apos;s reference price can mean stale data on one side, thin routing, or a
              genuine arbitrage window. Verify before acting.
            </p>
          </section>
        </div>

        <aside style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <section className="panel">
            <div className="panel-head" style={{ padding: "0 0 10px", borderBottom: "1px solid var(--line)", marginBottom: 12 }}>
              <h3>Size the exit</h3>
            </div>
            <SlippageSimulator liquidityUsd={detail.liquidityUsd} priceUsd={detail.priceUsd} />
          </section>

          <section className="panel">
            <div className="panel-head" style={{ padding: "0 0 10px", borderBottom: "1px solid var(--line)", marginBottom: 4 }}>
              <h3>Exit ladder</h3>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr 1fr 1fr", gap: 8, padding: "4px 0 8px", borderBottom: "1px solid rgba(148,190,220,0.075)" }}>
              <span className="tiny dim">Impact cap</span>
              <span className="tiny mono" style={{ textAlign: "right" }}>1%</span>
              <span className="tiny mono" style={{ textAlign: "right" }}>5%</span>
              <span className="tiny mono" style={{ textAlign: "right" }}>10%</span>
              <span className="tiny dim">Sell size</span>
              <span className="tiny mono" style={{ textAlign: "right" }}>{detail.exit.depth1PctUsd === null ? "—" : fmtUsd(detail.exit.depth1PctUsd, { compact: false })}</span>
              <span className="tiny mono" style={{ textAlign: "right" }}>{detail.exit.depth5PctUsd === null ? "—" : fmtUsd(detail.exit.depth5PctUsd, { compact: false })}</span>
              <span className="tiny mono" style={{ textAlign: "right" }}>{detail.exit.depth10PctUsd === null ? "—" : fmtUsd(detail.exit.depth10PctUsd, { compact: false })}</span>
            </div>
            <p className="tiny dim" style={{ margin: "8px 0 0" }}>Largest exit that stays within the stated price move, estimated on the deepest token-side pool.</p>
            <div className="tiny dim">
              Coverage: {detail.exit.volumeCoverage === null ? "—" : `${(detail.exit.volumeCoverage * 100).toFixed(detail.exit.volumeCoverage < 0.1 ? 2 : detail.exit.volumeCoverage < 1 ? 1 : 0)}¢ of depth per $1 of 24h volume`}
            </div>
          </section>

          <section className="panel">
            <div className="panel-head" style={{ padding: "0 0 10px", borderBottom: "1px solid var(--line)", marginBottom: 4 }}>
              <h3>Risk flags</h3>
              <span className="hint">{detail.flags.length}</span>
            </div>
            {detail.flags.length === 0 ? (
              <p className="tiny muted" style={{ margin: "8px 0 0" }}>
                No structural flags fired. That is not a safety guarantee — only that the checks below found nothing.
              </p>
            ) : (
              detail.flags.map((flag) => (
                <div className="flag" key={flag.id}>
                  <span className="dot" data-sev={flag.severity} />
                  <div>
                    <div className="ft">{flag.title}</div>
                    <div className="fbody">{flag.detail}</div>
                    <div className="src">{flag.source}</div>
                  </div>
                </div>
              ))
            )}
          </section>

          <section className="panel">
            <div className="panel-head" style={{ padding: "0 0 10px", borderBottom: "1px solid var(--line)", marginBottom: 10 }}>
              <h3>Solana mint state</h3>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                <span className="tiny dim">Mint authority</span>
                <span className="tiny mono" style={{ color: detail.onchain?.mintAuthority ? "#fb7185" : "#5eead4" }}>
                  {detail.onchain ? (detail.onchain.mintAuthority ? shortAddress(detail.onchain.mintAuthority, 4) : "revoked") : "unknown"}
                </span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                <span className="tiny dim">Freeze authority</span>
                <span className="tiny mono" style={{ color: detail.onchain?.freezeAuthority ? "#fbbf24" : "#5eead4" }}>
                  {detail.onchain ? (detail.onchain.freezeAuthority ? shortAddress(detail.onchain.freezeAuthority, 4) : "revoked") : "unknown"}
                </span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                <span className="tiny dim">Supply</span>
                <span className="tiny mono">{supply === null ? "—" : supply.toLocaleString("en-US", { maximumFractionDigits: 0 })}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                <span className="tiny dim">LP locked</span>
                <span className="tiny mono">{detail.lpLockedPct === null ? "not reported" : `${detail.lpLockedPct.toFixed(1)}%`}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                <span className="tiny dim">Total holders</span>
                <span className="tiny mono">{detail.totalHolders === null ? "—" : detail.totalHolders.toLocaleString("en-US")}</span>
              </div>
            </div>
            <p className="tiny dim" style={{ marginBottom: 0 }}>
              Mint state read via Solana RPC, indexer fallback when the public endpoint is throttled.
            </p>
          </section>

          <section className="panel">
            <div className="panel-head" style={{ padding: "0 0 10px", borderBottom: "1px solid var(--line)", marginBottom: 10 }}>
              <h3>Sources</h3>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {sources.map((source) => (
                <div key={`${source.kind}-${source.name}`} style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                  <span className="dot" style={{ width: 7, height: 7, borderRadius: "50%", marginTop: 6, background: source.ok ? "#5eead4" : "#fb7185", flex: "none" }} />
                  <div style={{ minWidth: 0 }}>
                    <div className="tiny">{source.name}</div>
                    <div className="tiny dim">
                      {source.origin} · {fmtRelative(source.fetchedAt)}
                      {source.note ? ` · ${source.note}` : ""}
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div className="tiny dim" style={{ marginTop: 10 }}>
              <DataAttribution compact />
            </div>
            {warnings.length > 0 ? (
              <div className="tiny dim" style={{ marginTop: 10 }}>
                {warnings.slice(0, 3).map((warning) => (
                  <div key={warning}>· {warning}</div>
                ))}
              </div>
            ) : null}
          </section>
        </aside>
      </div>

      {detail.description ? (
        <section className="panel method" style={{ marginTop: 18 }}>
          <div className="eyebrow">Project description · from CoinGecko token metadata</div>
          <p style={{ marginBottom: 0 }}>{detail.description.slice(0, 900)}</p>
          {detail.websites.length > 0 ? (
            <div className="chips" style={{ marginTop: 12 }}>
              {detail.websites.slice(0, 4).map((site) => (
                <a key={site} className="badge" data-tone="info" href={site} target="_blank" rel="noreferrer">
                  {site.replace(/^https?:\/\//, "").split("/")[0].replace(/^www\./, "")} ↗
                </a>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
