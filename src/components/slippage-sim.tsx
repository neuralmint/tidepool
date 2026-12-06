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
          <div className="needle" style={{ left: `calc(${needle}% - 1.5px)` }} />
        </div>
        <div className="gauge-labels">
          <span>0%</span>
          <span>1%</span>
          <span>10%</span>
          <span>100%</span>
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
        <div>
          <div className="tiny dim">ESTIMATED PRICE IMPACT</div>
          <div className="mono" style={{ fontSize: 26, color: impact === null ? "var(--muted)" : impact >= 25 ? "#fb7185" : impact >= 10 ? "#fbbf24" : "#5eead4" }}>
            {impact === null ? "no depth" : formatImpact(impact)}
          </div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div className="tiny dim">EXIT SIZE</div>
          <div className="mono" style={{ fontSize: 15 }}>
            {fmtUsd(size)}
          </div>
        </div>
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
