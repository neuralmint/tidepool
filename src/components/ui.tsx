import type { ReactNode } from "react";
import { fmtPct } from "@/lib/format";
import { VERDICT_LABEL, type ExitVerdict } from "@/lib/exit";
import type { RiskLevel, Severity } from "@/lib/types";

export function Logo({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M2 14c3.2 0 3.2-2.4 6.4-2.4S11.6 14 14.8 14 18 11.6 22 11.6" stroke="#5eead4" strokeWidth="2" strokeLinecap="round" />
      <path d="M2 19c3.2 0 3.2-2.4 6.4-2.4S11.6 19 14.8 19 18 16.6 22 16.6" stroke="#2dd4bf" strokeWidth="2" strokeLinecap="round" opacity="0.55" />
      <path d="M2 9c3.2 0 3.2-2.4 6.4-2.4S11.6 9 14.8 9 18 6.6 22 6.6" stroke="#a78bfa" strokeWidth="2" strokeLinecap="round" opacity="0.8" />
    </svg>
  );
}

export function ModePill({ mode }: { mode: string }) {
  return (
    <span className="mode-pill" data-mode={mode} title={mode === "mock" ? "Deterministic fixture data — not market data" : "Live upstream APIs"}>
      <span className="dot" />
      {mode === "mock" ? "Mock data" : "Live data"}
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

export function ScoreRing({ total, size = 46 }: { total: number; size?: number }) {
  const radius = size / 2 - 4;
  const circumference = 2 * Math.PI * radius;
  const filled = (Math.max(0, Math.min(100, total)) / 100) * circumference;
  const color = total >= 70 ? "#5eead4" : total >= 50 ? "#a3e635" : total >= 32 ? "#fbbf24" : "#fb7185";
  return (
    <span className="score-ring" style={{ width: size, height: size }} title={`Exit score ${total}/100`}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="rgba(148,190,220,0.16)" strokeWidth="3" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="3"
          strokeDasharray={`${filled} ${circumference - filled}`}
          strokeLinecap="round"
        />
      </svg>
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
