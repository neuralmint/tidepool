import { NextResponse } from "next/server";
import { readStore, mutateStore } from "@/lib/store";
import { normalizeRules } from "@/lib/alerts";
import { fetchPoolSnapshot, fetchTokensMulti } from "@/lib/providers/geckoterminal";
import { dataMode } from "@/lib/providers";
import type { RiskLevel, WatchItem } from "@/lib/types";
import { alignBaseline, type MarketPoint } from "@/lib/watchlist";

export const dynamic = "force-dynamic";

interface AddPayload {
  action: "add";
  token: {
    address: string;
    symbol: string;
    name: string;
    imageUrl?: string | null;
    priceUsd?: number | null;
    liquidityUsd?: number | null;
    volume24hUsd?: number | null;
    score?: number | null;
    riskLevel?: RiskLevel | null;
    top10Pct?: number | null;
    poolAddress?: string | null;
    topPool?: { address?: string | null } | null;
  };
}

interface AddressPayload {
  action: "remove" | "reset";
  address: string;
}

interface RulesPayload {
  action: "rules";
  rules: Record<string, unknown>;
}

type Payload = AddPayload | AddressPayload | RulesPayload;

async function pointFromPool(poolAddress: string, tokenAddress: string): Promise<MarketPoint> {
  const pool = await fetchPoolSnapshot(poolAddress);
  const isBase = pool.baseAddress === tokenAddress;
  return {
    priceUsd: isBase ? pool.basePriceUsd : pool.quotePriceUsd,
    liquidityUsd: pool.liquidityUsd,
    volume24hUsd: pool.volume24hUsd,
  };
}

function finite(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export async function GET() {
  const store = await readStore();
  return NextResponse.json(store, { headers: { "cache-control": "no-store" } });
}

export async function POST(request: Request) {
  let payload: Payload;
  try {
    payload = (await request.json()) as Payload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (payload.action === "add") {
    const token = payload.token;
    if (!token || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(token.address)) {
      return NextResponse.json({ error: "A valid Solana mint address is required." }, { status: 400 });
    }
    const seed = {
      priceUsd: finite(token.priceUsd),
      liquidityUsd: finite(token.liquidityUsd),
      volume24hUsd: finite(token.volume24hUsd),
      score: finite(token.score) ?? 0,
      riskLevel: token.riskLevel ?? ("low" as RiskLevel),
      top10Pct: finite(token.top10Pct),
      capturedAt: new Date().toISOString(),
    };
    const rawPool = token.poolAddress ?? token.topPool?.address ?? null;
    const poolAddress = rawPool && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(rawPool) ? rawPool : null;
    let point: MarketPoint | null = null;
    if (dataMode() === "live") {
      try {
        point = poolAddress ? await pointFromPool(poolAddress, token.address) : (await fetchTokensMulti([token.address])).tokens[0] ?? null;
      } catch {
        // The discovery snapshot is still a usable fallback baseline.
      }
    }
    const item: WatchItem = {
      address: token.address,
      symbol: String(token.symbol ?? "?").slice(0, 20),
      name: String(token.name ?? "Unknown").slice(0, 80),
      imageUrl: token.imageUrl ?? null,
      poolAddress,
      addedAt: new Date().toISOString(),
      baseline: alignBaseline(seed, point),
      lastCheckedAt: null,
      notes: null,
    };
    const store = await mutateStore((state) => {
      state.watchlist = [item, ...state.watchlist.filter((entry) => entry.address !== item.address)];
      return state;
    });
    return NextResponse.json(store);
  }

  if (payload.action === "remove") {
    const store = await mutateStore((state) => {
      state.watchlist = state.watchlist.filter((entry) => entry.address !== payload.address);
      state.alerts = state.alerts.filter((alert) => alert.address !== payload.address);
      return state;
    });
    return NextResponse.json(store);
  }

  if (payload.action === "reset") {
    const current = await readStore();
    const existing = current.watchlist.find((entry) => entry.address === payload.address);
    if (!existing) return NextResponse.json({ error: "Token is not on the watchlist." }, { status: 404 });

    let point: MarketPoint | null = null;
    if (dataMode() === "live") {
      try {
        point = existing.poolAddress
          ? await pointFromPool(existing.poolAddress, existing.address)
          : (await fetchTokensMulti([payload.address])).tokens[0] ?? null;
      } catch {
        // Re-anchor on the last known values rather than failing the action.
      }
    }
    const store = await mutateStore((state) => {
      const item = state.watchlist.find((entry) => entry.address === payload.address);
      if (item) item.baseline = alignBaseline(item.baseline, point);
      return state;
    });
    return NextResponse.json(store);
  }

  if (payload.action === "rules") {
    const rewritten = await mutateStore((state) => {
      state.rules = normalizeRules(payload.rules as Record<string, number>, state.rules);
      return state;
    });
    return NextResponse.json(rewritten);
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
