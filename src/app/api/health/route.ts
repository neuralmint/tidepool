import { NextResponse } from "next/server";
import { dataMode } from "@/lib/providers";
import { dexEndpoint } from "@/lib/providers/geckoterminal";
import { coinGeckoConfigured, isProKey } from "@/lib/providers/coingecko";
import { listSources } from "@/lib/sources";

export const dynamic = "force-dynamic";

export async function GET() {
  const endpoint = dexEndpoint();
  return NextResponse.json(
    {
      mode: dataMode(),
      keyConfigured: coinGeckoConfigured(),
      keyPlan: coinGeckoConfigured() ? (isProKey() ? "pro" : "demo") : "keyless",
      dexSource: endpoint.name,
      dexHost: new URL(endpoint.base).host,
      solanaRpc: process.env.SOLANA_RPC_URL ? "custom" : "public mainnet-beta",
      indexer: process.env.TIDEPOOL_DISABLE_INDEXER === "1" ? "disabled" : "rugcheck",
      sources: listSources(),
    },
    { headers: { "cache-control": "no-store" } },
  );
}
