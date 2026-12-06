"use client";

import { useState } from "react";
import { formatImpact, slippageForSize } from "@/lib/exit";
import { fmtUsd } from "@/lib/format";

const PRESETS = [1_000, 10_000, 50_000, 250_000];

export function SlippageSimulator({ liquidityUsd, priceUsd }: { liquidityUsd: number | null; priceUsd: number | null }) {
  const [size, setSize] = useState(10_000);
  const impact = slippageForSize(liquidityUsd, size);
  const positionSize = priceUsd && priceUsd > 0 ? size / priceUsd : null;
  const clamped = impact === null ? 0 : Math.min(100, impact);
  const needle = Math.min(97, Math.max(1.5, (Math.log10(Math.max(clamped, 0.1) + 1) / Math.log10(101)) * 100));

  return (
    <div className="sim">
      <div className="sim-row">
        <label className="sim-input">
          <span>$</span>
          <input
            type="number"
            min={100}
            step={500}
            value={size}
            onChange={(event) => setSize(Math.max(100, Number(event.target.value) || 0))}
            aria-label="Exit size in USD"
          />
        </label>
      </div>
      <div className="sim-row">
        {PRESETS.map((preset) => (
          <button key={preset} type="button" className="btn btn-sm" data-active={size === preset} onClick={() => setSize(preset)}>
            {preset >= 1000 ? `$${preset / 1000}k` : `$${preset}`}
          </button>
        ))}
      </div>

      <div>
        <div className="gauge" aria-hidden="true">
          <div className="mask" />
          <div className="needle" style={{ left: `calc(${needle}% - 2.5px)` }} />
        </div>
        <div className="gauge-labels">
          <span>0%</span>
          <span>1%</span>
          <span>10%</span>
          <span>100%</span>
        </div>
      </div>

      <div style={{ borderTop: "2px solid var(--ink)", paddingTop: 9 }}>
        <div className="tiny dim">ESTIMATED PRICE MOVE</div>
        <div
          style={{
            fontFamily: "var(--display)",
            fontSize: 54,
            fontWeight: 900,
            lineHeight: 0.85,
            letterSpacing: "-0.01em",
            color: impact === null ? "var(--muted)" : impact >= 10 ? "var(--red)" : "var(--ink)",
          }}
        >
          {impact === null ? "NO DEPTH" : formatImpact(impact)}
        </div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, borderTop: "1px solid var(--ink)", paddingTop: 7 }}>
        <span className="tiny dim">EXIT SIZE</span>
        <span className="mono tiny" style={{ fontWeight: 700 }}>{fmtUsd(size)}</span>
      </div>
      <p className="tiny dim" style={{ margin: 0 }}>
        {positionSize !== null
          ? `≈ ${positionSize.toLocaleString("en-US", { maximumFractionDigits: positionSize > 1e6 ? 0 : 2 })} tokens against ${fmtUsd(liquidityUsd)} of deepest-pool depth. `
          : ""}
        Constant-product estimate: impact = size / (liquidity/2 + size). Not a quote.
      </p>
    </div>
  );
}
