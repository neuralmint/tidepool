"use client";

import { useState } from "react";
import Link from "next/link";
import { Delta, ScoreRing, SeverityBadge, TokenAvatar } from "@/components/ui";
import { exitMetrics, formatImpact } from "@/lib/exit";
import { fmtPrice, fmtUsd } from "@/lib/format";
import type { AlertEvent, AlertRules, StoreFile, WatchItem } from "@/lib/types";
import type { MultiTokenPoint } from "@/lib/providers/geckoterminal";

interface Props {
  initial: StoreFile;
  mode: string;
}

export function WatchlistClient({ initial, mode }: Props) {
  const [store, setStore] = useState(initial);
  const [points, setPoints] = useState<Map<string, MultiTokenPoint>>(new Map());
  const [scanning, setScanning] = useState(false);
  const [savingRules, setSavingRules] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [rulesDraft, setRulesDraft] = useState<AlertRules>(initial.rules);

  async function scan() {
    setScanning(true);
    setMessage(null);
    try {
      const response = await fetch("/api/alerts", { method: "POST" });
      const payload = (await response.json()) as {
        evaluation: { checked: number; triggered: AlertEvent[]; skipped: string[] };
        alerts: AlertEvent[];
        watchlist: WatchItem[];
        snapshot: MultiTokenPoint[];
      };
      if (!response.ok) throw new Error("Scan failed");
      setStore((current) => ({ ...current, alerts: payload.alerts, watchlist: payload.watchlist }));
      setPoints(new Map(payload.snapshot.map((point) => [point.address, point])));
      setMessage(
        `${payload.evaluation.checked} token${payload.evaluation.checked === 1 ? "" : "s"} checked · ${payload.evaluation.triggered.length} new alert${payload.evaluation.triggered.length === 1 ? "" : "s"}`,
      );
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Scan failed");
    } finally {
      setScanning(false);
    }
  }

  async function saveRules() {
    setSavingRules(true);
    setMessage(null);
    try {
      const response = await fetch("/api/watchlist", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "rules", rules: rulesDraft }),
      });
      const payload = (await response.json()) as StoreFile & { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Could not save rules");
      setStore(payload);
      setRulesDraft(payload.rules);
      setMessage("Alert rules saved.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not save rules");
    } finally {
      setSavingRules(false);
    }
  }

  async function act(action: "remove" | "reset", address: string) {
    setMessage(null);
    try {
      const response = await fetch("/api/watchlist", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action, address }),
      });
      const payload = (await response.json()) as StoreFile & { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Action failed");
      setStore(payload);
      setMessage(action === "remove" ? "Removed from watchlist." : "Baseline re-anchored to the latest scan.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Action failed");
    }
  }

  const watchlist = store.watchlist;
  const alerts = store.alerts;
  const exits = watchlist.map((item) => {
    const point = points.get(item.address);
    return exitMetrics(point?.liquidityUsd ?? item.baseline.liquidityUsd, point?.volume24hUsd ?? item.baseline.volume24hUsd);
  });
  const worst = exits.reduce((value, exit) => Math.max(value, exit.slipFor10kPct ?? 0), 0);

  return (
    <div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <button type="button" className="btn btn-primary" onClick={scan} disabled={scanning || watchlist.length === 0}>
          {scanning ? "Scanning…" : "Scan watchlist now"}
        </button>
        <a className="btn btn-sm" href="/api/export?format=csv">
          Export CSV ↓
        </a>
        <a className="btn btn-sm" href="/api/export?format=json" target="_blank" rel="noreferrer">
          Export JSON ↗
        </a>
        <span className="tiny dim">
          {mode === "mock" ? "Mock mode: scans the fixture snapshot, no network." : "One batched CoinGecko onchain request per scan."}
        </span>
      </div>

      {message ? (
        <div className="banner" data-tone="info" style={{ marginTop: 12 }}>
          <span>■</span>
          <div>{message}</div>
        </div>
      ) : null}

      <div className="stat-strip" style={{ marginTop: 18 }}>
        <div className="stat">
          <div className="k">Watching</div>
          <div className="v">{watchlist.length}</div>
          <div className="s">baselines captured when added</div>
        </div>
        <div className="stat">
          <div className="k">Alerts logged</div>
          <div className="v">{alerts.length}</div>
          <div className="s">{alerts.filter((alert) => alert.severity === "critical").length} critical</div>
        </div>
        <div className="stat">
          <div className="k">Worst $10k exit</div>
          <div className="v" style={{ color: worst >= 25 ? "#fb7185" : worst >= 10 ? "#fbbf24" : "#5eead4" }}>
            {watchlist.length === 0 ? "—" : formatImpact(worst)}
          </div>
          <div className="s">across watched tokens</div>
        </div>
        <div className="stat">
          <div className="k">Cooldown</div>
          <div className="v">{store.rules.cooldownMinutes}m</div>
          <div className="s">per token, per alert kind</div>
        </div>
      </div>

      <section className="section" style={{ marginTop: 30 }}>
        <div className="section-head">
          <div>
            <div className="eyebrow">Watchlist</div>
            <h2>Baseline vs now.</h2>
            <p>
              Alerts compare the live snapshot with the baseline captured when you added the token. Values marked “now” update after a scan;
              otherwise the stored baseline is shown.
            </p>
          </div>
        </div>
        <div className="panel panel-tight">
          {watchlist.length === 0 ? (
            <div className="empty">
              <h3>Nothing on the watchlist yet</h3>
              <p>Pick a token from the board, or open any exit report and hit Watch.</p>
              <Link href="/" className="btn btn-primary" style={{ marginTop: 10 }}>
                Browse the board →
              </Link>
            </div>
          ) : (
            <>
              <div className="watch-row tiny dim" style={{ padding: "10px 20px", fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase" }}>
                <span>Token</span>
                <span>Baseline</span>
                <span>Now</span>
                <span>Depth</span>
                <span>$10k exit</span>
                <span>Risk</span>
                <span />
              </div>
              {watchlist.map((item, index) => {
                const point = points.get(item.address);
                const exit = exits[index];
                return (
                  <div className="watch-row" key={item.address}>
                    <div style={{ display: "flex", gap: 10, alignItems: "center", minWidth: 0 }}>
                      <TokenAvatar symbol={item.symbol} imageUrl={item.imageUrl} />
                      <div style={{ minWidth: 0 }}>
                        <Link href={`/token/${item.address}`} style={{ fontWeight: 600 }}>
                          {item.symbol}
                        </Link>
                        <div className="tiny dim" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {item.name}
                        </div>
                      </div>
                    </div>
                    <div className="mono tiny">{fmtPrice(item.baseline.priceUsd)}</div>
                    <div className="mono tiny">
                      {point ? (
                        <>
                          {fmtPrice(point.priceUsd)}{" "}
                          <Delta
                            value={
                              item.baseline.priceUsd && point.priceUsd !== null
                                ? ((point.priceUsd - item.baseline.priceUsd) / item.baseline.priceUsd) * 100
                                : null
                            }
                          />
                        </>
                      ) : (
                        <span className="dim">scan to update</span>
                      )}
                    </div>
                    <div className="mono tiny">{fmtUsd(point?.liquidityUsd ?? item.baseline.liquidityUsd)}</div>
                    <div className="mono tiny" style={{ color: (exit.slipFor10kPct ?? 0) >= 10 ? "#fbbf24" : "#5eead4" }}>
                      {formatImpact(exit.slipFor10kPct)}
                    </div>
                    <div>
                      <span className="badge" data-tone={item.baseline.riskLevel}>
                        {item.baseline.riskLevel}
                      </span>
                    </div>
                    <div style={{ display: "flex", gap: 4, justifyContent: "flex-end" }}>
                      <button type="button" className="btn btn-sm btn-ghost" title="Re-anchor baseline to current data" onClick={() => act("reset", item.address)}>
                        Reset
                      </button>
                      <button type="button" className="btn btn-sm btn-ghost" title="Remove from watchlist" onClick={() => act("remove", item.address)}>
                        ✕
                      </button>
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>
      </section>

      <div className="detail-grid" style={{ marginTop: 34 }}>
        <section className="panel">
          <div className="panel-head" style={{ padding: "0 0 12px", borderBottom: "1px solid var(--line)", marginBottom: 4 }}>
            <h3>Alert timeline</h3>
            <span className="hint">{alerts.length} events</span>
          </div>
          {alerts.length === 0 ? (
            <div className="empty" style={{ padding: 24 }}>
              <h3>No alerts yet</h3>
              <p>Run a scan after watchlisting a few tokens. Rules fire on movement since the baseline, not on absolute price.</p>
            </div>
          ) : (
            alerts.slice(0, 24).map((alert) => (
              <div className="alert-item" key={alert.id}>
                <span className="when">{alert.createdAt.slice(5, 16).replace("T", " ")} UTC</span>
                <div>
                  <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    <SeverityBadge severity={alert.severity} />
                    <Link href={`/token/${alert.address}`} style={{ fontWeight: 600, fontSize: 13 }}>
                      {alert.title}
                    </Link>
                  </div>
                  <div className="tiny muted" style={{ marginTop: 2 }}>
                    {alert.detail}
                  </div>
                </div>
              </div>
            ))
          )}
        </section>

        <aside className="panel">
          <div className="panel-head" style={{ padding: "0 0 12px", borderBottom: "1px solid var(--line)", marginBottom: 12 }}>
            <h3>Alert rules</h3>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <label className="tiny muted">
              Pump threshold (% since baseline)
              <input className="input" type="number" min={1} max={1000} value={rulesDraft.pumpPct} onChange={(event) => setRulesDraft({ ...rulesDraft, pumpPct: Number(event.target.value) })} style={{ width: "100%", marginTop: 4 }} />
            </label>
            <label className="tiny muted">
              Dump threshold (% since baseline)
              <input className="input" type="number" min={1} max={1000} value={rulesDraft.dumpPct} onChange={(event) => setRulesDraft({ ...rulesDraft, dumpPct: Number(event.target.value) })} style={{ width: "100%", marginTop: 4 }} />
            </label>
            <label className="tiny muted">
              Liquidity drop (% since baseline)
              <input className="input" type="number" min={1} max={100} value={rulesDraft.liquidityDropPct} onChange={(event) => setRulesDraft({ ...rulesDraft, liquidityDropPct: Number(event.target.value) })} style={{ width: "100%", marginTop: 4 }} />
            </label>
            <label className="tiny muted">
              Volume spike (× baseline)
              <input className="input" type="number" min={1.1} max={100} step={0.1} value={rulesDraft.volumeSpikeX} onChange={(event) => setRulesDraft({ ...rulesDraft, volumeSpikeX: Number(event.target.value) })} style={{ width: "100%", marginTop: 4 }} />
            </label>
            <label className="tiny muted">
              Cooldown (minutes)
              <input className="input" type="number" min={0} max={10080} value={rulesDraft.cooldownMinutes} onChange={(event) => setRulesDraft({ ...rulesDraft, cooldownMinutes: Number(event.target.value) })} style={{ width: "100%", marginTop: 4 }} />
            </label>
            <button type="button" className="btn btn-primary" onClick={saveRules} disabled={savingRules}>
              {savingRules ? "Saving…" : "Save rules"}
            </button>
            <p className="tiny dim" style={{ margin: 0 }}>
              A cooldown suppresses repeat alerts of the same kind for a token, so a bleed does not flood the timeline. Reset a baseline
              after acting on an alert.
            </p>
          </div>
        </aside>
      </div>

      {watchlist.length > 0 ? (
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 22, alignItems: "center" }}>
          <ScoreRing total={Math.round(watchlist.reduce((sum, item) => sum + item.baseline.score, 0) / watchlist.length)} size={40} />
          <span className="tiny dim">average exit score captured at baseline</span>
        </div>
      ) : null}
    </div>
  );
}
