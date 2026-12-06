"use client";

import { useState } from "react";
import { WatchButton, type WatchPayload } from "@/components/watch-button";

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="copy-addr"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1400);
        } catch {
          setCopied(false);
        }
      }}
    >
      {copied ? "copied" : label}
    </button>
  );
}

export function DetailActions({ token, watched }: { token: WatchPayload; watched: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
      <WatchButton token={token} initialWatched={watched} />
      <a className="btn btn-sm" href={`/card/${token.address}`}>
        Poster →
      </a>
      <a className="btn btn-sm" href={`/api/brief/${token.address}?format=png`} target="_blank" rel="noreferrer">
        PNG ↓
      </a>
      <a className="btn btn-sm" href={`/api/brief/${token.address}?format=json`} target="_blank" rel="noreferrer">
        JSON
      </a>
      <button
        type="button"
        className="btn btn-sm"
        onClick={async () => {
          const text = `${token.symbol}: a $10k exit moves this market. A quote is not a door. Exit report → ${window.location.href}`;
          try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 1600);
          } catch {
            setCopied(false);
          }
        }}
      >
        {copied ? "Copied share text" : "Copy share text"}
      </button>
    </div>
  );
}
