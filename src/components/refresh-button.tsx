"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

export function RefreshButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [spinning, setSpinning] = useState(false);

  return (
    <button
      type="button"
      className="btn btn-sm"
      disabled={pending || spinning}
      onClick={() => {
        setSpinning(true);
        startTransition(() => {
          router.refresh();
          setTimeout(() => setSpinning(false), 600);
        });
      }}
      title="Refresh data (cache is revalidated)"
    >
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" style={{ animation: spinning ? "spin 0.8s linear" : undefined }}>
        <path d="M20 11a8 8 0 1 0-2.3 6.3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <path d="M20 5v6h-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {pending ? "Refreshing" : "Refresh"}
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </button>
  );
}
