import type { ReactNode } from "react";
import { fmtPct } from "@/lib/format";
import { VERDICT_LABEL, type ExitVerdict } from "@/lib/exit";
import type { RiskLevel, Severity } from "@/lib/types";

/** A print-block mark: an exit arrow through a red bar. */
export function Logo({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <rect x="1" y="1" width="30" height="30" stroke="#f1ece0" strokeWidth="2" />
      <path d="M5 27 L27 5" stroke="#d3261a" strokeWidth="6" />
      <path d="M16 6h10v10" stroke="#f1ece0" strokeWidth="3" />
      <path d="M26 6 L17 15" stroke="#f1ece0" strokeWidth="3" />
    </svg>
  );
}

export function ModePill({ mode }: { mode: string }) {
  return (
    <span
      className="mode-pill"
      data-mode={mode}
      title={mode === "mock" ? "Synthetic fixtures — not market data" : "Live upstream APIs"}
    >
      <span className="dot" />
      {mode === "mock" ? "Mock fixtures" : "Live data"}
    </span>
  );
}

export function TokenAvatar({ symbol, imageUrl, size }: { symbol: string; imageUrl: string | null; size?: number }) {
  const style = size ? { width: size, height: size } : undefined;
  if (imageUrl) {
    return (
      <span className="token-avatar" style={style}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />
      </span>
    );
  }
  return (
    <span className="token-avatar" style={style} aria-hidden="true">
      {symbol.replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase() || "?"}
    </span>
  );
}

export function Delta({ value, children }: { value: number | null; children?: ReactNode }) {
  if (value === null) return <span className="delta-flat">—</span>;
  const cls = value > 0.05 ? "delta-up" : value < -0.05 ? "delta-down" : "delta-flat";
  return <span className={cls}>{children ?? fmtPct(value)}</span>;
}

export function VerdictBadge({ verdict }: { verdict: ExitVerdict }) {
  return (
    <span className="badge" data-tone={verdict}>
      {VERDICT_LABEL[verdict]}
    </span>
  );
}

export function RiskBadge({ level }: { level: RiskLevel }) {
  return (
    <span className="badge" data-tone={level}>
      {level} risk
    </span>
  );
}

export function SeverityBadge({ severity }: { severity: Severity }) {
  return (
    <span className="badge" data-tone={severity}>
      {severity}
    </span>
  );
}

/**
 * The score as a printer's block, not a gauge. The number is the point; the
 * red corner rule is the only decoration.
 */
export function ScoreRing({ total, size = 46 }: { total: number; size?: number }) {
  return (
    <span className="score-ring" style={{ width: size, height: size }} title={`Exit score ${total}/100`}>
      <span className="inner">
        <b>{total}</b>
        <span>SCORE</span>
      </span>
    </span>
  );
}

export function Bar({ ratio, color }: { ratio: number; color?: string }) {
  return (
    <span className="bar">
      <span style={{ width: `${Math.max(0, Math.min(1, ratio)) * 100}%`, background: color }} />
    </span>
  );
}

export function SourceTag({ children }: { children: ReactNode }) {
  return <span className="badge" data-tone="info">{children}</span>;
}
