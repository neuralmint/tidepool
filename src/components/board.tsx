"use client";

import { useMemo, useState } from "react";
import { TokenCard } from "@/components/token-card";
import type { DiscoveryResult, TokenSummary } from "@/lib/types";

type Tab = "all" | "mirage" | "clean" | "flagged";
type Sort = "score" | "volume" | "impact" | "liquidity";

const RISK_RANK: Record<string, number> = { low: 0, medium: 1, high: 2, critical: 3 };

function isMirage(token: TokenSummary): boolean {
  return token.exit.verdict === "trap" || token.exit.verdict === "thin";
}

export function Board({ result, watched }: { result: DiscoveryResult; watched: string[] }) {
  const [tab, setTab] = useState<Tab>("all");
  const [query, setQuery] = useState("");
  const [minLiquidity, setMinLiquidity] = useState(0);
  const [maxRisk, setMaxRisk] = useState("critical");
  const [sort, setSort] = useState<Sort>("score");
  const [watchedSet, setWatchedSet] = useState<Set<string>>(() => new Set(watched));

  const tokens = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const filtered = result.tokens.filter((token) => {
      if ((token.liquidityUsd ?? 0) < minLiquidity) return false;
      if (RISK_RANK[token.riskLevel] > RISK_RANK[maxRisk]) return false;
      if (tab === "mirage" && !isMirage(token)) return false;
      if (tab === "clean" && token.exit.verdict !== "clean" && token.exit.verdict !== "workable") return false;
      if (tab === "flagged" && token.riskLevel === "low") return false;
      if (!needle) return true;
      return (
        token.symbol.toLowerCase().includes(needle) ||
        token.name.toLowerCase().includes(needle) ||
        token.address.toLowerCase().includes(needle)
      );
    });
    return filtered.sort((a, b) => {
      if (sort === "volume") return (b.volume24hUsd ?? 0) - (a.volume24hUsd ?? 0);
      if (sort === "liquidity") return (b.liquidityUsd ?? 0) - (a.liquidityUsd ?? 0);
      if (sort === "impact") return (b.exit.slipFor10kPct ?? 0) - (a.exit.slipFor10kPct ?? 0);
      return b.score.total - a.score.total;
    });
  }, [result.tokens, query, minLiquidity, maxRisk, tab, sort]);

  const counts = useMemo(
    () => ({
      all: result.tokens.length,
      mirage: result.tokens.filter(isMirage).length,
      clean: result.tokens.filter((token) => token.exit.verdict === "clean" || token.exit.verdict === "workable").length,
      flagged: result.tokens.filter((token) => token.riskLevel !== "low").length,
    }),
    [result.tokens],
  );

  return (
    <div>
      <div className="panel" style={{ marginBottom: 16, padding: 14 }}>
        <div className="filters">
          <div className="seg" role="tablist" aria-label="View">
            <button type="button" data-active={tab === "all"} onClick={() => setTab("all")}>
              All {counts.all}
            </button>
            <button type="button" data-active={tab === "mirage"} onClick={() => setTab("mirage")}>
              Mirage {counts.mirage}
            </button>
            <button type="button" data-active={tab === "clean"} onClick={() => setTab("clean")}>
              Clean exits {counts.clean}
            </button>
            <button type="button" data-active={tab === "flagged"} onClick={() => setTab("flagged")}>
              Flagged {counts.flagged}
            </button>
          </div>
          <div style={{ flex: 1 }} />
          <input
            className="input"
            placeholder="Search symbol, name or mint"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            style={{ minWidth: 210 }}
            aria-label="Search tokens"
          />
          <select className="select" value={minLiquidity} onChange={(event) => setMinLiquidity(Number(event.target.value))} aria-label="Minimum liquidity">
            <option value={0}>Any depth</option>
            <option value={25_000}>≥ $25k depth</option>
            <option value={100_000}>≥ $100k depth</option>
            <option value={500_000}>≥ $500k depth</option>
            <option value={1_000_000}>≥ $1M depth</option>
          </select>
          <select className="select" value={maxRisk} onChange={(event) => setMaxRisk(event.target.value)} aria-label="Maximum risk">
            <option value="low">Low risk only</option>
            <option value="medium">Up to medium</option>
            <option value="high">Up to high</option>
            <option value="critical">Any risk</option>
          </select>
          <select className="select" value={sort} onChange={(event) => setSort(event.target.value as Sort)} aria-label="Sort">
            <option value="score">Best exit score</option>
            <option value="volume">Most volume</option>
            <option value="impact">Worst $10k exit</option>
            <option value="liquidity">Most indexed depth</option>
          </select>
        </div>
        <div className="tiny dim" style={{ marginTop: 10 }}>
          Showing {tokens.length} of {result.tokens.length} scored tokens from {result.stats.poolsScanned} pools · scored{" "}
          {new Date(result.dataFetchedAt).toISOString().slice(11, 16)} UTC{result.origin === "cache" ? " · cached" : ""}
        </div>
      </div>

      {tokens.length === 0 ? (
        <div className="panel empty">
          <h3>No tokens match those filters</h3>
          <p>Loosen the depth floor or risk ceiling. Discovery only returns tokens above ${result.stats.medianLiquidityUsd.toLocaleString("en-US")} median depth.</p>
        </div>
      ) : (
        <div className="card-grid">
          {tokens.map((token) => (
            <TokenCard
              key={token.address}
              token={token}
              watched={watchedSet.has(token.address)}
              onToggled={(address, isWatched) => {
                setWatchedSet((current) => {
                  const next = new Set(current);
                  if (isWatched) next.add(address);
                  else next.delete(address);
                  return next;
                });
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
