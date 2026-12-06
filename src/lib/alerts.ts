/**
 * Alert engine. Compares the latest batch token snapshot against the baseline
 * captured when the token was watchlisted. Pure and deterministic so the demo,
 * tests and UI all reason from the same rules.
 */
import { num } from "@/lib/format";
import type { AlertEvent, AlertKind, AlertRules, Severity, WatchItem } from "@/lib/types";
import type { MultiTokenPoint } from "@/lib/providers/geckoterminal";

function severityFor(kind: AlertKind, magnitude: number, rule: AlertRules): Severity {
  if (kind === "price-pump" || kind === "price-dump") {
    return magnitude >= rule.pumpPct * 2 ? "critical" : "warn";
  }
  if (kind === "liquidity-drop") {
    return magnitude >= rule.liquidityDropPct * 1.5 ? "critical" : "warn";
  }
  return magnitude >= rule.volumeSpikeX * 2 ? "warn" : "info";
}

function makeAlert(
  item: WatchItem,
  kind: AlertKind,
  title: string,
  detail: string,
  value: number,
  severity: Severity,
  now: number,
): AlertEvent {
  return {
    id: `${item.address.slice(0, 8)}-${kind}-${now}`,
    address: item.address,
    symbol: item.symbol,
    kind,
    severity,
    title,
    detail,
    value: Math.round(value * 100) / 100,
    createdAt: new Date(now).toISOString(),
  };
}

function onCooldown(alerts: AlertEvent[], address: string, kind: AlertKind, rules: AlertRules, now: number): boolean {
  const cutoff = now - rules.cooldownMinutes * 60_000;
  return alerts.some(
    (alert) => alert.address === address && alert.kind === kind && Date.parse(alert.createdAt) >= cutoff,
  );
}

export interface EvaluateInput {
  items: WatchItem[];
  points: Map<string, MultiTokenPoint>;
  rules: AlertRules;
  history: AlertEvent[];
  now?: number;
}

export function evaluateWatchlist(input: EvaluateInput): { triggered: AlertEvent[]; skipped: string[] } {
  const now = input.now ?? Date.now();
  const triggered: AlertEvent[] = [];
  const skipped: string[] = [];
  const history = [...input.history];

  for (const item of input.items) {
    const point = input.points.get(item.address);
    if (!point) {
      skipped.push(`${item.symbol}: no fresh market point`);
      continue;
    }
    const baseline = item.baseline;
    const rules = input.rules;

    if (baseline.priceUsd && point.priceUsd !== null) {
      const changePct = ((point.priceUsd - baseline.priceUsd) / baseline.priceUsd) * 100;
      if (changePct >= rules.pumpPct && !onCooldown(history, item.address, "price-pump", rules, now)) {
        const alert = makeAlert(
          item,
          "price-pump",
          `${item.symbol} is up ${changePct.toFixed(0)}% since you watched it`,
          `Price moved from $${baseline.priceUsd.toPrecision(4)} to $${point.priceUsd.toPrecision(4)}.`,
          changePct,
          severityFor("price-pump", changePct, rules),
          now,
        );
        triggered.push(alert);
        history.push(alert);
      }
      if (changePct <= -rules.dumpPct && !onCooldown(history, item.address, "price-dump", rules, now)) {
        const alert = makeAlert(
          item,
          "price-dump",
          `${item.symbol} is down ${Math.abs(changePct).toFixed(0)}%`,
          `Price moved from $${baseline.priceUsd.toPrecision(4)} to $${point.priceUsd.toPrecision(4)}.`,
          changePct,
          severityFor("price-dump", Math.abs(changePct), rules),
          now,
        );
        triggered.push(alert);
        history.push(alert);
      }
    }

    if (baseline.liquidityUsd && point.liquidityUsd !== null) {
      const dropPct = ((baseline.liquidityUsd - point.liquidityUsd) / baseline.liquidityUsd) * 100;
      if (dropPct >= rules.liquidityDropPct && !onCooldown(history, item.address, "liquidity-drop", rules, now)) {
        const alert = makeAlert(
          item,
          "liquidity-drop",
          `Liquidity drained from ${item.symbol}'s pool`,
          `Pool depth fell ${dropPct.toFixed(0)}% to $${Math.round(point.liquidityUsd).toLocaleString("en-US")}. Your exit just got worse.`,
          dropPct,
          severityFor("liquidity-drop", dropPct, rules),
          now,
        );
        triggered.push(alert);
        history.push(alert);
      }
    }

    if (baseline.volume24hUsd && baseline.volume24hUsd > 0 && point.volume24hUsd !== null) {
      const multiple = point.volume24hUsd / baseline.volume24hUsd;
      if (multiple >= rules.volumeSpikeX && !onCooldown(history, item.address, "volume-spike", rules, now)) {
        const alert = makeAlert(
          item,
          "volume-spike",
          `${item.symbol} volume is ${multiple.toFixed(1)}× its baseline`,
          `24h volume rose to $${Math.round(point.volume24hUsd).toLocaleString("en-US")}. Check whether liquidity rose with it.`,
          multiple,
          severityFor("volume-spike", multiple, rules),
          now,
        );
        triggered.push(alert);
        history.push(alert);
      }
    }
  }

  return { triggered, skipped };
}

export function normalizeRules(input: Partial<AlertRules> | undefined, base: AlertRules): AlertRules {
  const pick = (value: unknown, fallback: number, min: number, max: number): number => {
    const parsed = num(value);
    if (parsed === null) return fallback;
    return Math.min(max, Math.max(min, parsed));
  };
  return {
    pumpPct: pick(input?.pumpPct, base.pumpPct, 1, 1000),
    dumpPct: pick(input?.dumpPct, base.dumpPct, 1, 1000),
    liquidityDropPct: pick(input?.liquidityDropPct, base.liquidityDropPct, 1, 100),
    volumeSpikeX: pick(input?.volumeSpikeX, base.volumeSpikeX, 1.1, 100),
    cooldownMinutes: pick(input?.cooldownMinutes, base.cooldownMinutes, 0, 10_080),
  };
}
