import { NextResponse } from "next/server";
import { evaluateWatchlist } from "@/lib/alerts";
import { mutateStore, readStore } from "@/lib/store";
import { snapshotWatchlist } from "@/lib/watch-scan";
import type { AlertEvaluation } from "@/lib/types";

export const dynamic = "force-dynamic";

export const maxDuration = 30;

export async function GET() {
  const store = await readStore();
  return NextResponse.json({ alerts: store.alerts, rules: store.rules }, { headers: { "cache-control": "no-store" } });
}

export async function POST() {
  const store = await readStore();
  if (store.watchlist.length === 0) {
    const empty: AlertEvaluation = { checked: 0, triggered: [], skipped: ["Watchlist is empty."], evaluatedAt: new Date().toISOString() };
    return NextResponse.json({ evaluation: empty, alerts: store.alerts, watchlist: store.watchlist, snapshot: [] });
  }

  const { points, skipped } = await snapshotWatchlist(store.watchlist);

  const { triggered, skipped: evalSkipped } = evaluateWatchlist({
    items: store.watchlist,
    points,
    rules: store.rules,
    history: store.alerts,
  });

  const updated = await mutateStore((state) => {
    if (triggered.length > 0) state.alerts = [...triggered, ...state.alerts].slice(0, 300);
    const checkedAt = new Date().toISOString();
    for (const item of state.watchlist) item.lastCheckedAt = checkedAt;
    return state;
  });

  const evaluation: AlertEvaluation = {
    checked: points.size,
    triggered,
    skipped: [...skipped, ...evalSkipped],
    evaluatedAt: new Date().toISOString(),
  };
  return NextResponse.json({ evaluation, alerts: updated.alerts, watchlist: updated.watchlist, snapshot: [...points.values()] });
}
