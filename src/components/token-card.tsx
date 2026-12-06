import Link from "next/link";
import { Delta, RiskBadge, ScoreRing, TokenAvatar, VerdictBadge } from "@/components/ui";
import { WatchButton, type WatchPayload } from "@/components/watch-button";
import { formatImpact } from "@/lib/exit";
import { fmtPct, fmtPrice, fmtUsd } from "@/lib/format";
import type { TokenSummary } from "@/lib/types";

export function watchPayload(token: TokenSummary): WatchPayload {
  return {
    address: token.address,
    symbol: token.symbol,
    name: token.name,
    imageUrl: token.imageUrl,
    priceUsd: token.priceUsd,
    liquidityUsd: token.liquidityUsd,
    volume24hUsd: token.volume24hUsd,
    score: token.score.total,
    riskLevel: token.riskLevel,
    top10Pct: token.holderScan?.top10Pct ?? null,
    poolAddress: token.topPool.address,
  };
}

export function TokenCard({
  token,
  watched,
  onToggled,
}: {
  token: TokenSummary;
  watched: boolean;
  onToggled?: (address: string, watched: boolean) => void;
}) {
  const slip = token.exit.slipFor10kPct;
  const ratioToColor = slip === null ? undefined : slip >= 25 ? "#fb7185" : slip >= 10 ? "#fbbf24" : "#5eead4";
  const flags = token.flags.filter((flag) => flag.severity !== "info").slice(0, 2);

  return (
    <article className="token-card fade-in">
      <div className="token-card-top">
        <TokenAvatar symbol={token.symbol} imageUrl={token.imageUrl} />
        <div className="token-name">
          <div className="sym">
            {token.symbol}
            <VerdictBadge verdict={token.exit.verdict} />
          </div>
          <div className="nm">{token.name}</div>
        </div>
        <div className="token-price">
          <div className="p">{fmtPrice(token.priceUsd)}</div>
          <div className="c">
            <Delta value={token.change.h24} />
          </div>
        </div>
      </div>

      <div className="metrics-row">
        <div className="metric">
          <div className="k">Depth</div>
          <div className="v">{fmtUsd(token.liquidityUsd)}</div>
        </div>
        <div className="metric">
          <div className="k">24h vol</div>
          <div className="v">{fmtUsd(token.volume24hUsd)}</div>
        </div>
        <div className="metric">
          <div className="k">$10k exit</div>
          <div className="v" style={{ color: ratioToColor }}>
            {formatImpact(slip)}
          </div>
        </div>
      </div>

      <div className="exit-line">
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="tiny muted">
            {token.exit.depth10PctUsd === null
              ? "No depth measured"
              : `${fmtUsd(token.exit.depth10PctUsd)} exits at ≤10% impact`}
          </div>
          <div className="tiny dim" style={{ marginTop: 3 }}>
            {token.exit.volumeCoverage === null
              ? `${fmtUsd(token.volume24hUsd)} 24h volume`
              : `${(token.exit.volumeCoverage * 100).toFixed(token.exit.volumeCoverage < 0.1 ? 2 : token.exit.volumeCoverage < 1 ? 1 : 0)}¢ depth per $1 traded`}
          </div>
        </div>
        <ScoreRing total={token.score.total} />
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <RiskBadge level={token.riskLevel} />
        {flags.map((flag) => (
          <span key={flag.id} className="badge" data-tone={flag.severity === "critical" ? "critical" : "thin"}>
            {flag.title.length > 26 ? `${flag.title.slice(0, 25)}…` : flag.title}
          </span>
        ))}
        <span className="tiny dim" style={{ marginLeft: "auto" }}>
          {token.poolCount} pool{token.poolCount === 1 ? "" : "s"} · {fmtPct(token.change.h24)}
        </span>
      </div>

      <div style={{ display: "flex", gap: 8 }}>
        <Link href={`/token/${token.address}`} className="btn btn-sm" style={{ flex: 1 }}>
          Exit report →
        </Link>
        <WatchButton token={watchPayload(token)} initialWatched={watched} onToggled={onToggled} compact />
      </div>
    </article>
  );
}
