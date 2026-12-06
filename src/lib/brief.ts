/**
 * "Exit Report" poster: a 1200x640 SVG (and PNG) built like a protest
 * broadsheet — paper ground, black rule, red verdict, one number that cannot
 * be avoided. It is generated from the same report data as the app.
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import QRCode from "qrcode";
import { Resvg } from "@resvg/resvg-js";
import { FONT_DATA } from "@/lib/fonts-data";
import { escapeXml, fmtPct, fmtPrice, fmtUsd } from "@/lib/format";
import { VERDICT_LABEL, formatImpact } from "@/lib/exit";
import { coinGeckoConfigured } from "@/lib/providers/coingecko";
import type { TokenDetail } from "@/lib/types";

const COLORS = {
  paper: "#f1ece0",
  paper2: "#e5ddcb",
  ink: "#0c0c0b",
  text: "#0c0c0b",
  muted: "#5f5a4f",
  dim: "#8d8574",
  red: "#d3261a",
  white: "#f1ece0",
};

const DISPLAY = "DejaVu Sans, sans-serif";
const MONO = "DejaVu Sans Mono, monospace";
const BODY = "DejaVu Sans, sans-serif";
const FONT_DIR = path.join(tmpdir(), "tidepool-fonts");
const FONT_FILES = Object.keys(FONT_DATA).map((name) => path.join(FONT_DIR, name));
let fontsReady = false;

function ensureFonts(): string[] {
  if (!fontsReady) {
    mkdirSync(FONT_DIR, { recursive: true });
    for (const [name, data] of Object.entries(FONT_DATA)) {
      const file = path.join(FONT_DIR, name);
      if (!existsSync(file)) writeFileSync(file, Buffer.from(data, "base64"));
    }
    fontsReady = true;
  }
  return FONT_FILES;
}

function truncate(value: string, max: number): string {
  return value.length <= max ? value : `${value.slice(0, max - 1)}…`;
}

function verdictColor(verdict: string): string {
  return verdict === "trap" || verdict === "thin" ? COLORS.red : COLORS.ink;
}

function verdictBar(verdict: string): string {
  if (verdict === "trap") return "THERE IS NO EXIT AT SIZE.";
  if (verdict === "thin") return "THE DOOR IS NARROWER THAN THE TAPE.";
  if (verdict === "workable") return "SMALLER SIZES ONLY. DO NOT EXIT ALL AT ONCE.";
  if (verdict === "clean") return "THE DOOR IS OPEN. VERIFY BEFORE YOU CELEBRATE.";
  return "NO USABLE POOL DEPTH WAS FOUND.";
}

function riskLines(token: TokenDetail): string {
  const ranked = [...token.flags].sort((a, b) => severityRank(b.severity) - severityRank(a.severity)).slice(0, 3);
  if (ranked.length === 0) {
    return `<text x="48" y="478" font-family="${BODY}" font-size="17" fill="${COLORS.muted}">No structural flags fired in the pools, mint or holder scan.</text>`;
  }
  return ranked
    .map((flag, index) => {
      const color = flag.severity === "critical" ? COLORS.red : COLORS.ink;
      return `
  <rect x="48" y="${458 + index * 27}" width="9" height="9" fill="${color}" />
  <text x="66" y="${467 + index * 27}" font-family="${BODY}" font-size="17" fill="${COLORS.ink}">${escapeXml(truncate(flag.title, 66))}</text>`;
    })
    .join("");
}

function severityRank(severity: string): number {
  return severity === "critical" ? 3 : severity === "warn" ? 2 : 1;
}

function metric(x: number, y: number, label: string, value: string): string {
  return `
  <text x="${x}" y="${y}" font-family="${MONO}" font-size="11" letter-spacing="1" fill="${COLORS.red}">${escapeXml(label)}</text>
  <text x="${x}" y="${y + 25}" font-family="${MONO}" font-size="23" font-weight="700" fill="${COLORS.white}">${escapeXml(value)}</text>`;
}

export interface BriefInput {
  token: TokenDetail;
  qrDataUrl?: string | null;
  generatedAt?: Date;
}

export function briefSvg(input: BriefInput): string {
  const { token } = input;
  const generated = input.generatedAt ?? new Date();
  const issued = generated.toISOString().slice(0, 10);
  const color = verdictColor(token.exit.verdict);
  const slip = token.exit.slipFor10kPct;
  const coveragePct = token.exit.volumeCoverage !== null ? token.exit.volumeCoverage * 100 : null;
  const top10 = token.holders?.top10Pct ?? null;
  const qr = input.qrDataUrl
    ? `<image href="${input.qrDataUrl}" x="1096" y="526" width="78" height="78" />`
    : "";
  const symbol = escapeXml(truncate(token.symbol, 16));
  const name = escapeXml(truncate(token.name, 34));
  const score = token.score.total;
  const mock = token.origin === "mock";
  const addressShort = escapeXml(truncate(token.address, 18));
  const provenance = mock ? "MOCK FIXTURES · SYNTHETIC DATA" : `SNAPSHOT ${issued}`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="640" viewBox="0 0 1200 640">
  <rect width="1200" height="640" fill="${COLORS.paper}" />
  <rect x="0" y="0" width="1200" height="80" fill="${COLORS.ink}" />
  <rect x="1184" y="0" width="16" height="640" fill="${COLORS.red}" />

  <g font-family="${BODY}">
    <text x="48" y="54" font-family="${DISPLAY}" font-size="42" font-weight="900" letter-spacing="0.5" fill="${COLORS.white}">TIDEPOOL</text>
    <text x="286" y="52" font-family="${MONO}" font-size="13" letter-spacing="2" fill="${COLORS.white}">THE EXIT LEDGER / POSTER NO. 0042</text>
    <text x="1144" y="52" text-anchor="end" font-family="${MONO}" font-size="13" letter-spacing="1" fill="${mock ? COLORS.red : COLORS.white}">${mock ? `MOCK FIXTURES · ${issued}` : issued}</text>

    <text x="48" y="122" font-family="${MONO}" font-size="12" letter-spacing="2" fill="${COLORS.red}">THE $10,000 EXIT TEST</text>
    <text x="48" y="214" font-family="${DISPLAY}" font-size="96" font-weight="900" letter-spacing="-1" fill="${COLORS.ink}">${symbol}</text>
    <text x="48" y="246" font-family="${MONO}" font-size="14" fill="${COLORS.muted}">${name} · ${escapeXml(truncate(token.address, 26))}</text>

    <text x="48" y="300" font-family="${MONO}" font-size="12" letter-spacing="2" fill="${COLORS.muted}">VERDICT</text>
    <text x="48" y="370" font-family="${DISPLAY}" font-size="72" font-weight="900" fill="${color}">${escapeXml(VERDICT_LABEL[token.exit.verdict])}</text>
    <text x="48" y="402" font-family="${BODY}" font-size="20" fill="${COLORS.ink}">A $10k sell moves this market ${escapeXml(formatImpact(slip))}.</text>

    <rect x="48" y="420" width="664" height="34" fill="${COLORS.ink}" />
    <text x="60" y="443" font-family="${MONO}" font-size="14" font-weight="700" letter-spacing="1" fill="${COLORS.paper}">${escapeXml(verdictBar(token.exit.verdict))}</text>

    ${riskLines(token)}

    <text x="48" y="546" font-family="${MONO}" font-size="10" fill="${COLORS.muted}">Estimate: impact = size / (liquidity/2 + size), constant-product pool. Not a quote.</text>
    <text x="48" y="566" font-family="${MONO}" font-size="10" fill="${COLORS.muted}">Data provided by CoinGecko (coingecko.com) · ${coinGeckoConfigured() ? "Powered by CoinGecko API" : "On-chain data provided by GeckoTerminal"}</text>
    <text x="48" y="586" font-family="${MONO}" font-size="10" fill="${COLORS.muted}">Solscan: solscan.io/token/${addressShort} · Sample-dependent screening signal, not investment advice.</text>
    <text x="48" y="606" font-family="${MONO}" font-size="10" letter-spacing="0.5" fill="${mock ? COLORS.red : COLORS.muted}">${provenance}</text>

    <rect x="752" y="104" width="400" height="384" fill="${COLORS.ink}" />
    <text x="780" y="140" font-family="${MONO}" font-size="12" letter-spacing="2" fill="${COLORS.red}">THE NUMBERS</text>
    ${metric(780, 184, "PRICE", fmtPrice(token.priceUsd))}
    ${metric(982, 184, "24H CHANGE", fmtPct(token.change.h24))}
    ${metric(780, 254, "DEEPEST POOL", fmtUsd(token.liquidityUsd))}
    ${metric(982, 254, "24H TAPE", fmtUsd(token.volume24hUsd))}
    ${metric(780, 324, "EXIT DEPTH @ -10%", fmtUsd(token.exit.depth10PctUsd))}
    ${metric(982, 324, "TOP 10 HOLD", top10 === null ? "—" : `${top10.toFixed(0)}%`)}
    <line x1="780" y1="374" x2="1124" y2="374" stroke="${COLORS.red}" stroke-width="2" />
    <text x="780" y="408" font-family="${MONO}" font-size="11" letter-spacing="1" fill="${COLORS.red}">EXIT SCORE</text>
    <text x="780" y="452" font-family="${DISPLAY}" font-size="48" font-weight="900" fill="${COLORS.white}">${score}/100</text>
    <text x="982" y="408" font-family="${MONO}" font-size="11" letter-spacing="1" fill="${COLORS.red}">DOOR / TAPE</text>
    <text x="982" y="447" font-family="${MONO}" font-size="24" font-weight="700" fill="${COLORS.white}">${coveragePct === null ? "—" : `${coveragePct.toFixed(coveragePct < 0.1 ? 2 : coveragePct < 10 ? 1 : 0)}¢`}</text>
    <text x="982" y="468" font-family="${MONO}" font-size="11" fill="${COLORS.dim}">per $1 traded</text>

    ${qr}
    <text x="1174" y="518" text-anchor="end" font-family="${MONO}" font-size="9" letter-spacing="1" fill="${COLORS.muted}">SCAN TO VERIFY</text>
  </g>
</svg>`;
}

export async function qrDataUrl(address: string): Promise<string | null> {
  try {
    return await QRCode.toDataURL(`https://solscan.io/token/${address}`, {
      margin: 1,
      width: 208,
      color: { dark: COLORS.ink, light: COLORS.paper },
    });
  } catch {
    return null;
  }
}

export async function briefPng(token: TokenDetail): Promise<Buffer> {
  const qr = await qrDataUrl(token.address);
  const svg = briefSvg({ token, qrDataUrl: qr });
  const renderer = new Resvg(svg, {
    fitTo: { mode: "width", value: 1200 },
    font: { loadSystemFonts: false, fontFiles: ensureFonts(), defaultFontFamily: "DejaVu Sans" },
    background: COLORS.paper,
  });
  return renderer.render().asPng();
}
