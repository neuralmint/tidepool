/**
 * "Exit Report" share card: a 1200x630 SVG (and PNG) that states the verdict,
 * the exit math and the risk flags in one glance. This is the media artifact —
 * it is generated from the same numbers as the app, never hand-tuned.
 */
import QRCode from "qrcode";
import { Resvg } from "@resvg/resvg-js";
import { escapeXml, fmtPct, fmtPrice, fmtUsd } from "@/lib/format";
import { VERDICT_COPY, VERDICT_LABEL, formatImpact } from "@/lib/exit";
import { coinGeckoConfigured } from "@/lib/providers/coingecko";
import type { TokenDetail } from "@/lib/types";

const COLORS = {
  bg: "#050b12",
  panel: "#0b1622",
  line: "#1b2c3d",
  text: "#e6f1f8",
  muted: "#7d93a6",
  cyan: "#5eead4",
  amber: "#fbbf24",
  rose: "#fb7185",
  lime: "#a3e635",
  slate: "#94a3b8",
};

const VERDICT_COLOR: Record<string, string> = {
  clean: COLORS.cyan,
  workable: COLORS.lime,
  thin: COLORS.amber,
  trap: COLORS.rose,
  unknown: COLORS.slate,
};

function truncate(value: string, max: number): string {
  return value.length <= max ? value : `${value.slice(0, max - 1)}…`;
}

function riskChips(token: TokenDetail): string {
  const ranked = [...token.flags].sort((a, b) => severityRank(b.severity) - severityRank(a.severity)).slice(0, 3);
  if (ranked.length === 0) {
    return `<text x="72" y="472" font-family="Liberation Sans, DejaVu Sans, sans-serif" font-size="20" fill="${COLORS.muted}">No structural flags in the pools, mint or holder scan.</text>`;
  }
  return ranked
    .map((flag, index) => {
      const color = flag.severity === "critical" ? COLORS.rose : flag.severity === "warn" ? COLORS.amber : COLORS.slate;
      const y = 432 + index * 46;
      return `
  <circle cx="82" cy="${y}" r="6" fill="${color}" />
  <text x="100" y="${y + 7}" font-family="Liberation Sans, DejaVu Sans, sans-serif" font-size="24" fill="${COLORS.text}">${escapeXml(truncate(flag.title, 58))}</text>`;
    })
    .join("");
}

function severityRank(severity: string): number {
  return severity === "critical" ? 3 : severity === "warn" ? 2 : 1;
}

function sparkline(token: TokenDetail): string {
  if (token.ohlcv.length < 2) return "";
  const values = token.ohlcv.map((candle) => candle.c);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || max || 1;
  const points = values
    .map((value, index) => {
      const x = 828 + (index / (values.length - 1)) * 300;
      const y = 150 + (1 - (value - min) / span) * 70;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  const rising = values[values.length - 1] >= values[0];
  return `<polyline points="${points}" fill="none" stroke="${rising ? COLORS.cyan : COLORS.rose}" stroke-width="3" stroke-linejoin="round" />`;
}

function scoreRing(token: TokenDetail): string {
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const progress = (token.score.total / 100) * circumference;
  return `
  <circle cx="1060" cy="352" r="${radius}" fill="none" stroke="${COLORS.line}" stroke-width="10" />
  <circle cx="1060" cy="352" r="${radius}" fill="none" stroke="${COLORS.cyan}" stroke-width="10"
    stroke-dasharray="${progress.toFixed(1)} ${(circumference - progress).toFixed(1)}"
    stroke-linecap="round" transform="rotate(-90 1060 352)" />
  <text x="1060" y="356" text-anchor="middle" font-family="Liberation Sans, DejaVu Sans, sans-serif" font-size="42" font-weight="700" fill="${COLORS.text}">${token.score.total}</text>
  <text x="1060" y="382" text-anchor="middle" font-family="Liberation Sans, DejaVu Sans, sans-serif" font-size="15" fill="${COLORS.muted}">EXIT SCORE</text>`;
}

export interface BriefInput {
  token: TokenDetail;
  qrDataUrl?: string | null;
  generatedAt?: Date;
}

export function briefSvg(input: BriefInput): string {
  const { token } = input;
  const generated = input.generatedAt ?? new Date();
  const verdictColor = VERDICT_COLOR[token.exit.verdict] ?? COLORS.slate;
  const slip = token.exit.slipFor10kPct;
  const chainUrl = `https://solscan.io/token/${token.address}`;
  const coveragePct = token.exit.volumeCoverage !== null ? token.exit.volumeCoverage * 100 : null;
  const top10 = token.holders?.top10Pct ?? null;
  const cardAddress = truncate(token.address, 22);
  const qr = input.qrDataUrl
    ? `<image href="${input.qrDataUrl}" x="1076" y="536" width="84" height="84" />`
    : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="640" viewBox="0 0 1200 640">
  <defs>
    <linearGradient id="bgGlow" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0b2a33" />
      <stop offset="55%" stop-color="${COLORS.bg}" />
      <stop offset="100%" stop-color="#170b24" />
    </linearGradient>
  </defs>
  <rect width="1200" height="640" fill="url(#bgGlow)" />
  <rect x="0" y="0" width="1200" height="640" fill="none" stroke="${COLORS.line}" />

  <g font-family="Liberation Sans, DejaVu Sans, sans-serif">
    <text x="44" y="62" font-size="26" font-weight="700" fill="${COLORS.cyan}">TIDEPOOL</text>
    <text x="176" y="62" font-size="22" fill="${COLORS.muted}">/ EXIT REPORT</text>
    <text x="1156" y="62" text-anchor="end" font-size="18" fill="${COLORS.muted}">${generated.toISOString().slice(0, 10)}</text>

    <text x="44" y="128" font-size="44" font-weight="700" fill="${COLORS.text}">${escapeXml(truncate(token.name, 30))}</text>
    <text x="44" y="164" font-size="24" fill="${COLORS.muted}">$${escapeXml(token.symbol)} · ${escapeXml(cardAddress)}</text>

    <rect x="44" y="204" width="560" height="330" rx="18" fill="${COLORS.panel}" stroke="${COLORS.line}" />
    <text x="72" y="250" font-size="18" letter-spacing="2" fill="${COLORS.muted}">THE $10,000 EXIT TEST</text>
    <text x="72" y="330" font-size="64" font-weight="700" fill="${verdictColor}">${escapeXml(VERDICT_LABEL[token.exit.verdict])}</text>
    <text x="72" y="372" font-size="26" fill="${COLORS.text}">A $10k sell moves this market ${escapeXml(formatImpact(slip))}.</text>
    <text x="72" y="402" font-size="18" fill="${COLORS.muted}">${escapeXml(truncate(VERDICT_COPY[token.exit.verdict], 74))}</text>
    ${riskChips(token)}

    <rect x="632" y="204" width="524" height="330" rx="18" fill="${COLORS.panel}" stroke="${COLORS.line}" />
    <text x="660" y="250" font-size="18" letter-spacing="2" fill="${COLORS.muted}">THE NUMBERS</text>
    ${metric(660, 300, "PRICE", fmtPrice(token.priceUsd))}
    ${metric(880, 300, "24H CHANGE", fmtPct(token.change.h24))}
    ${metric(660, 372, "DEEPEST POOL", fmtUsd(token.liquidityUsd))}
    ${metric(880, 372, "24H VOLUME", fmtUsd(token.volume24hUsd))}
    ${metric(660, 444, "EXIT DEPTH @ -10%", fmtUsd(token.exit.depth10PctUsd))}
    ${metric(880, 444, "TOP 10 HOLD", top10 === null ? "—" : `${top10.toFixed(0)}%`)}
    <text x="660" y="500" font-size="16" fill="${COLORS.muted}">Depth per $1 traded: ${coveragePct === null ? "—" : `${coveragePct.toFixed(coveragePct < 1 ? 2 : coveragePct < 10 ? 1 : 0)}¢`}</text>
    ${sparkline(token)}

    <text x="44" y="574" font-size="16" fill="${COLORS.muted}">Estimate: impact = size / (liquidity/2 + size), constant-product pool. Not a quote.</text>
    <text x="44" y="600" font-size="16" fill="${COLORS.muted}">Data provided by CoinGecko (coingecko.com) · ${coinGeckoConfigured() ? "Powered by CoinGecko API" : "On-chain data provided by GeckoTerminal"} · Solscan: ${escapeXml(shortUrl(chainUrl))}</text>
    ${qr}
  </g>
</svg>`;
}

function shortUrl(url: string): string {
  return url.replace(/^https?:\/\//, "");
}

function metric(x: number, y: number, label: string, value: string): string {
  return `
  <text x="${x}" y="${y}" font-size="15" fill="${COLORS.muted}">${escapeXml(label)}</text>
  <text x="${x}" y="${y + 32}" font-family="Liberation Mono, DejaVu Sans Mono, monospace" font-size="26" fill="${COLORS.text}">${escapeXml(value)}</text>`;
}

export async function qrDataUrl(address: string): Promise<string | null> {
  try {
    return await QRCode.toDataURL(`https://solscan.io/token/${address}`, { margin: 1, width: 208, color: { dark: "#050b12", light: "#e6f1f8" } });
  } catch {
    return null;
  }
}

export async function briefPng(token: TokenDetail): Promise<Buffer> {
  const qr = await qrDataUrl(token.address);
  const svg = briefSvg({ token, qrDataUrl: qr });
  const renderer = new Resvg(svg, {
    fitTo: { mode: "width", value: 1200 },
    font: { loadSystemFonts: true, defaultFontFamily: "Liberation Sans" },
    background: COLORS.bg,
  });
  return renderer.render().asPng();
}
