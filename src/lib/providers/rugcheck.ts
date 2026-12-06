/**
 * RugCheck (Solana token indexer) — optional holder labels, LP lock state and
 * community risk signals that raw pool data cannot provide. Best-effort: a
 * failure degrades the risk report, it never blocks the page.
 */
import { cached } from "@/lib/cache";
import { num } from "@/lib/format";
import { fetchJson } from "@/lib/http";
import { recordSource } from "@/lib/sources";
import type { IndexerRisk } from "@/lib/risk";
import type { HolderAccount, HolderReport, Origin } from "@/lib/types";

const BASE = "https://api.rugcheck.xyz/v1";

interface RawHolder {
  address?: string;
  owner?: string | null;
  pct?: number | null;
  uiAmount?: number | null;
  insider?: boolean;
}

interface RawRisk {
  name?: string;
  description?: string;
  level?: string;
}

interface RawReport {
  score_normalised?: number | null;
  rugged?: boolean;
  totalHolders?: number | null;
  topHolders?: RawHolder[] | null;
  risks?: RawRisk[] | null;
  mintAuthority?: string | null;
  freezeAuthority?: string | null;
  token?: { decimals?: number | null; supply?: number | null } | null;
  markets?: Array<{ lp?: { lpLockedPct?: number | null } | null }> | null;
}

export interface RugcheckSummary {
  holders: HolderReport | null;
  risks: IndexerRisk[];
  lpLockedPct: number | null;
  totalHolders: number | null;
  score: number | null;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  decimals: number | null;
  supply: number | null;
  rugged: boolean;
  origin: Origin;
  fetchedAt: string;
}

function toSeverity(level: string | undefined): IndexerRisk["level"] {
  if (level === "danger") return "danger";
  if (level === "warn") return "warn";
  return "info";
}

export async function fetchRugcheck(mint: string): Promise<RugcheckSummary | null> {
  if (process.env.TIDEPOOL_DISABLE_INDEXER === "1") return null;
  try {
    const hit = await cached<RawReport>(
      `rugcheck:report:${mint}:v1`,
      { ttlMs: 30 * 60_000, staleMs: 24 * 60 * 60 * 1000 },
      async () => {
        const payload = await fetchJson<RawReport>(`${BASE}/tokens/${mint}/report`, {
          perMinute: 12,
          timeoutMs: 25_000,
          retries: 1,
          label: `rugcheck ${mint}`,
        });
        return payload;
      },
    );
    const report = hit.value;
    const supply = num(report.token?.supply);
    const rawTop = Array.isArray(report.topHolders) ? report.topHolders : [];
    const top: HolderAccount[] = rawTop.slice(0, 20).map((holder) => {
      const pct = num(holder.pct) ?? (supply && num(holder.uiAmount) ? ((num(holder.uiAmount) as number) / supply) * 100 : 0);
      return {
        address: holder.address ?? "",
        owner: holder.owner ?? null,
        pct,
        uiAmount: num(holder.uiAmount),
        insider: holder.insider === true,
      };
    });
    const sumTop = (n: number) => top.slice(0, n).reduce((sum, holder) => sum + holder.pct, 0);
    const holders: HolderReport | null =
      top.length > 0
        ? {
            source: "rugcheck",
            label: "RugCheck · labelled top holders",
            top,
            top1Pct: sumTop(1),
            top10Pct: sumTop(10),
            top20Pct: sumTop(20),
            totalHolders: num(report.totalHolders),
            asOf: hit.fetchedAt,
          }
        : null;

    const lpValues = (report.markets ?? [])
      .map((market) => num(market?.lp?.lpLockedPct))
      .filter((value): value is number => value !== null);
    const lpLockedPct = lpValues.length > 0 ? Math.max(...lpValues) : null;

    const risks: IndexerRisk[] = (report.risks ?? [])
      .filter((risk) => typeof risk?.name === "string" && risk.name.length > 0)
      .slice(0, 5)
      .map((risk) => ({
        name: risk.name as string,
        description: risk.description ?? "Flagged by RugCheck's on-chain heuristics.",
        level: toSeverity(risk.level),
      }));

    recordSource({
      name: "RugCheck indexer",
      kind: "rugcheck",
      ok: true,
      origin: hit.stale ? "cache" : "live",
      fetchedAt: hit.fetchedAt,
      note: hit.stale ? "served from stale cache after a provider error" : null,
    });

    return {
      holders,
      risks,
      lpLockedPct,
      totalHolders: num(report.totalHolders),
      score: num(report.score_normalised),
      mintAuthority: report.mintAuthority ?? null,
      freezeAuthority: report.freezeAuthority ?? null,
      decimals: num(report.token?.decimals),
      supply,
      rugged: report.rugged === true,
      origin: hit.stale ? "cache" : "live",
      fetchedAt: hit.fetchedAt,
    };
  } catch (err) {
    recordSource({
      name: "RugCheck indexer",
      kind: "rugcheck",
      ok: false,
      origin: "live",
      fetchedAt: null,
      note: err instanceof Error ? err.message : "unavailable",
    });
    return null;
  }
}
