import { fmtPrice } from "@/lib/format";
import type { Candle } from "@/lib/types";

/** Price path + volume bars, pure SVG so it renders on the server with no JS. */
export function PriceChart({ candles, height = 220 }: { candles: Candle[]; height?: number }) {
  if (candles.length < 2) {
    return <div className="empty" style={{ padding: 40 }}>No OHLCV history returned for this pool.</div>;
  }
  const width = 900;
  const padTop = 14;
  const padBottom = 26;
  const plotHeight = height - padTop - padBottom;
  const closes = candles.map((candle) => candle.c);
  const min = Math.min(...closes);
  const max = Math.max(...closes);
  const span = max - min || max || 1;
  const x = (index: number) => (index / (candles.length - 1)) * width;
  const y = (value: number) => padTop + (1 - (value - min) / span) * plotHeight;
  const line = closes.map((value, index) => `${index === 0 ? "M" : "L"}${x(index).toFixed(1)},${y(value).toFixed(1)}`).join(" ");
  const area = `${line} L${width},${padTop + plotHeight} L0,${padTop + plotHeight} Z`;
  const rising = closes[closes.length - 1] >= closes[0];
  const stroke = rising ? "#5eead4" : "#fb7185";
  const maxVolume = Math.max(...candles.map((candle) => candle.v), 1);
  const volumeWidth = width / candles.length;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="chart-box" preserveAspectRatio="none" role="img" aria-label="Hourly price chart">
      <defs>
        <linearGradient id="chartFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.26" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0.25, 0.5, 0.75].map((fraction) => (
        <line
          key={fraction}
          x1="0"
          x2={width}
          y1={padTop + plotHeight * fraction}
          y2={padTop + plotHeight * fraction}
          stroke="rgba(148,190,220,0.12)"
          strokeDasharray="3 5"
        />
      ))}
      {candles.map((candle, index) => (
        <rect
          key={candle.t}
          x={x(index)}
          y={padTop + plotHeight - (candle.v / maxVolume) * (plotHeight * 0.22)}
          width={Math.max(1, volumeWidth * 0.7)}
          height={(candle.v / maxVolume) * (plotHeight * 0.22)}
          fill={candle.c >= candle.o ? "rgba(94,234,212,0.18)" : "rgba(251,113,133,0.18)"}
        />
      ))}
      <path d={area} fill="url(#chartFill)" />
      <path d={line} fill="none" stroke={stroke} strokeWidth="2" strokeLinejoin="round" />
      <text x="6" y={padTop + 10} fill="#5d7386" fontSize="10" fontFamily="monospace">
        {fmtPrice(max)}
      </text>
      <text x="6" y={padTop + plotHeight - 4} fill="#5d7386" fontSize="10" fontFamily="monospace">
        {fmtPrice(min)}
      </text>
      <text x={width - 6} y={height - 8} textAnchor="end" fill="#5d7386" fontSize="10" fontFamily="monospace">
        {new Date(candles[candles.length - 1].t).toISOString().slice(5, 16).replace("T", " ")} UTC
      </text>
    </svg>
  );
}
