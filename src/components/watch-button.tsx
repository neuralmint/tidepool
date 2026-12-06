"use client";

import { useState } from "react";

export interface WatchPayload {
  address: string;
  symbol: string;
  name: string;
  imageUrl: string | null;
  priceUsd: number | null;
  liquidityUsd: number | null;
  volume24hUsd: number | null;
  score: number;
  riskLevel: string;
  top10Pct: number | null;
  poolAddress: string | null;
}

export function WatchButton({
  token,
  initialWatched,
  onToggled,
  compact = false,
}: {
  token: WatchPayload;
  initialWatched: boolean;
  onToggled?: (address: string, watched: boolean) => void;
  compact?: boolean;
}) {
  const [watched, setWatched] = useState(initialWatched);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    setBusy(true);
    setError(null);
    const next = !watched;
    try {
      const response = await fetch("/api/watchlist", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          next
            ? { action: "add", token }
            : { action: "remove", address: token.address },
        ),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(payload.error ?? `HTTP ${response.status}`);
      }
      setWatched(next);
      onToggled?.(token.address, next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update watchlist");
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      className={`btn ${compact ? "btn-sm" : ""} ${watched ? "" : "btn-primary"}`}
      onClick={toggle}
      disabled={busy}
      title={error ?? (watched ? "Remove from watchlist" : "Watch this token for exit alerts")}
      aria-pressed={watched}
    >
      <svg width="12" height="12" viewBox="0 0 24 24" fill={watched ? "currentColor" : "none"} aria-hidden="true">
        <path d="M12 3l2.7 5.6 6.3.9-4.5 4.3 1.1 6.1L12 17l-5.6 2.9 1.1-6.1L3 9.5l6.3-.9L12 3z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
      </svg>
      {watched ? "Watching" : "Watch"}
    </button>
  );
}
