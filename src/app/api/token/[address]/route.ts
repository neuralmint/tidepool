import { NextResponse } from "next/server";
import { loadTokenData } from "@/lib/providers";

export const dynamic = "force-dynamic";

export const maxDuration = 60;

export async function GET(_request: Request, { params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)) {
    return NextResponse.json({ error: "That does not look like a Solana mint address." }, { status: 400 });
  }
  try {
    const bundle = await loadTokenData(address);
    return NextResponse.json(bundle, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Token lookup failed";
    return NextResponse.json({ error: message }, { status: /429|rate limit/i.test(message) ? 429 : 404 });
  }
}
