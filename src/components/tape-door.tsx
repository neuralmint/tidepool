"use client";

import { useState } from "react";
import { fmtUsd } from "@/lib/format";

/**
 * The thesis made physical: the 24h tape is a full-width black bar; the depth
 * that can actually exit at -10% is a red sliver underneath it. Pull the tape
 * and the volume hides itself, leaving only the door.
 */
export function TapeDoor({
  volume24hUsd,
  exitDepth10Usd,
  ratio,
  sampleSize,
}: {
  volume24hUsd: number;
  exitDepth10Usd: number;
  ratio: number;
  sampleSize: number;
}) {
  const [pulled, setPulled] = useState(false);
  const doorPct = ratio > 0 ? Math.max(1.1, Math.min(100, 100 / ratio)) : 0;

  return (
    <section className="tape-door" aria-labelledby="tape-door-title">
      <div className="td-head">
        <div>
          <div className="eyebrow" style={{ color: "var(--red)" }}>Exhibit A · the tape and the door</div>
          <h2 id="tape-door-title">The tape is not the door.</h2>
          <p>
            Volume is what printed. Depth is what can leave. Across {sampleSize} scored tokens, the tape is{" "}
            <strong style={{ color: "var(--paper)" }}>{ratio > 0 ? `${ratio.toFixed(0)}×` : "—"}</strong> the exit
            depth behind it at a 10% price move.
          </p>
        </div>
        <button
          type="button"
          className="btn"
          aria-pressed={pulled}
          onClick={() => setPulled((value) => !value)}
        >
          {pulled ? "Put the tape back" : "Pull the tape"}
        </button>
      </div>

      <div className="td-body">
        <div className="td-row">
          <span className="td-label">24h volume</span>
          <div className="td-track">
            <div className="td-tape" data-pulled={pulled}>
              24H TAPE · {fmtUsd(volume24hUsd, { compact: true })} TRADED
            </div>
          </div>
          <span className="td-value">{fmtUsd(volume24hUsd, { compact: true })}</span>
        </div>
        <div className="td-row">
          <span className="td-label">Exit at −10%</span>
          <div className="td-track">
            <div className="td-door" style={{ width: `${doorPct}%` }} />
          </div>
          <span className="td-value red">{fmtUsd(exitDepth10Usd, { compact: true })}</span>
        </div>
      </div>

      <div className="td-ratio">
        <div className="ratio">
          {ratio > 0 ? ratio.toFixed(0) : "—"}× <small>tape per door</small>
        </div>
        <p>
          At a 10% price move the whole sample can absorb{" "}
          <strong style={{ color: "var(--paper)" }}>{fmtUsd(exitDepth10Usd, { compact: true })}</strong> of selling
          against <strong style={{ color: "var(--paper)" }}>{fmtUsd(volume24hUsd, { compact: true })}</strong> of
          reported volume — about{" "}
          {ratio > 0 ? `${(100 / ratio).toFixed(100 / ratio < 10 ? 2 : 1)}¢` : "—"} of exit depth per $1 traded.
          {pulled ? " The tape is gone. The door is all that was ever there." : " Pull the tape."}
        </p>
      </div>
    </section>
  );
}
