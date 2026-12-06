import { NextResponse } from "next/server";
import { exitMetrics } from "@/lib/exit";
import { coinGeckoConfigured } from "@/lib/providers/coingecko";
import { readStore } from "@/lib/store";
import { snapshotWatchlist } from "@/lib/watch-scan";
import type { AlertEvent, WatchItem } from "@/lib/types";

export const dynamic = "force-dynamic";

export const maxDuration = 30;

function csvCell(value: string | number | null | undefined): string {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

interface Row {
  item: WatchItem;
  priceUsd: number | null;
  liquidityUsd: number | null;
  volume24hUsd: number | null;
  alerts: number;
}

async function rows(): Promise<Row[]> {
  const store = await readStore();
  const { points } = await snapshotWatchlist(store.watchlist);

  return store.watchlist.map((item) => {
    const point = points.get(item.address);
    return {
      item,
      priceUsd: point?.priceUsd ?? item.baseline.priceUsd,
      liquidityUsd: point?.liquidityUsd ?? item.baseline.liquidityUsd,
      volume24hUsd: point?.volume24hUsd ?? item.baseline.volume24hUsd,
      alerts: store.alerts.filter((alert: AlertEvent) => alert.address === item.address).length,
    };
  });
}

export async function GET(request: Request) {
  const format = new URL(request.url).searchParams.get("format") === "csv" ? "csv" : "json";
  const data = await rows();

  if (format === "json") {
    return NextResponse.json(
      {
        exportedAt: new Date().toISOString(),
        attribution: coinGeckoConfigured()
          ? "Data provided by CoinGecko. Powered by CoinGecko API. Onchain reads via Solana RPC; holder labels by RugCheck."
          : "Data provided by CoinGecko. On-chain data provided by GeckoTerminal. Onchain reads via Solana RPC; holder labels by RugCheck.",
        entries: data.map((row) => ({
          address: row.item.address,
          symbol: row.item.symbol,
          name: row.item.name,
          priceUsd: row.priceUsd,
          liquidityUsd: row.liquidityUsd,
          volume24hUsd: row.volume24hUsd,
          exit: exitMetrics(row.liquidityUsd, row.volume24hUsd),
          baseline: row.item.baseline,
          alerts: row.alerts,
        })),
      },
      { headers: { "cache-control": "no-store" } },
    );
  }

  const header = [
    "address",
    "symbol",
    "name",
    "price_usd",
    "liquidity_usd",
    "volume_24h_usd",
    "slip_10k_pct",
    "exit_depth_10pct_usd",
    "volume_coverage",
    "verdict",
    "baseline_score",
    "baseline_risk",
    "alerts",
    "added_at",
  ];
  const lines = [header.join(",")];
  for (const row of data) {
    const exit = exitMetrics(row.liquidityUsd, row.volume24hUsd);
    lines.push(
      [
        row.item.address,
        row.item.symbol,
        row.item.name,
        row.priceUsd,
        row.liquidityUsd,
        row.volume24hUsd,
        exit.slipFor10kPct?.toFixed(2) ?? "",
        exit.depth10PctUsd?.toFixed(0) ?? "",
        exit.volumeCoverage?.toFixed(4) ?? "",
        exit.verdict,
        row.item.baseline.score,
        row.item.baseline.riskLevel,
        row.alerts,
        row.item.addedAt,
      ]
        .map(csvCell)
        .join(","),
    );
  }

  return new Response(`${lines.join("\n")}\n`, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="tidepool-watchlist-${new Date().toISOString().slice(0, 10)}.csv"`,
      "cache-control": "no-store",
    },
  });
}
