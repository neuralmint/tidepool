import { NextResponse } from "next/server";
import { loadDiscoveryData, dataMode } from "@/lib/providers";

export const dynamic = "force-dynamic";

export const maxDuration = 60;

export async function GET() {
  try {
    const result = await loadDiscoveryData();
    return NextResponse.json(result, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Discovery failed";
    const rateLimited = /429|rate limit/i.test(message);
    return NextResponse.json(
      {
        error: rateLimited ? "Upstream rate limit hit. Cached pages still work; retry in a minute." : message,
        hint:
          dataMode() === "mock"
            ? "Mock mode is enabled."
            : "Add COINGECKO_API_KEY to .env.local for higher limits, or set TIDEPOOL_MODE=mock for the labelled offline demo.",
      },
      { status: rateLimited ? 429 : 502 },
    );
  }
}
