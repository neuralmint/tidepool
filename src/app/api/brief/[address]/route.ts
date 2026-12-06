import { NextResponse } from "next/server";
import { briefPng, briefSvg } from "@/lib/brief";
import { loadTokenData } from "@/lib/providers";

export const dynamic = "force-dynamic";

export const maxDuration = 60;

export async function GET(request: Request, { params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  const format = new URL(request.url).searchParams.get("format") ?? "png";
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)) {
    return NextResponse.json({ error: "Invalid Solana mint address." }, { status: 400 });
  }

  try {
    const { detail } = await loadTokenData(address);
    if (format === "json") {
      return NextResponse.json(detail, { headers: { "cache-control": "no-store" } });
    }
    if (format === "svg") {
      return new Response(briefSvg({ token: detail }), {
        headers: { "content-type": "image/svg+xml; charset=utf-8", "cache-control": "no-store" },
      });
    }
    const png = await briefPng(detail);
    return new Response(new Uint8Array(png), {
      headers: {
        "content-type": "image/png",
        "content-disposition": `inline; filename="tidepool-${detail.symbol.replace(/[^A-Za-z0-9]/g, "")}-exit-report.png"`,
        "cache-control": "no-store",
      },
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Report generation failed" }, { status: 502 });
  }
}
