import Link from "next/link";
import { DataAttribution } from "@/components/data-attribution";
import { loadTokenData } from "@/lib/providers";

export const dynamic = "force-dynamic";

export const maxDuration = 60;

export default async function CardPage({ params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  let symbol = "Token";
  let problem: string | null = null;
  try {
    const { detail } = await loadTokenData(address);
    symbol = detail.symbol;
  } catch (err) {
    problem = err instanceof Error ? err.message : "Report unavailable";
  }

  return (
    <div className="shell page" style={{ maxWidth: 1080 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <Link href={`/token/${address}`} className="btn btn-sm btn-ghost">
          ← Back to the exit report
        </Link>
        <div style={{ display: "flex", gap: 8 }}>
          <a className="btn btn-sm" href={`/api/brief/${address}?format=png`} download={`tidepool-${symbol}-exit-report.png`}>
            Download PNG
          </a>
          <a className="btn btn-sm" href={`/api/brief/${address}?format=svg`} target="_blank" rel="noreferrer">
            SVG
          </a>
          <a className="btn btn-sm" href={`/api/brief/${address}?format=json`} target="_blank" rel="noreferrer">
            JSON
          </a>
        </div>
      </div>

      <h1 style={{ fontSize: "clamp(24px, 3vw, 34px)", letterSpacing: "-0.03em", margin: "22px 0 6px" }}>The share card.</h1>
      <p className="muted" style={{ maxWidth: 720 }}>
        Generated server-side from the same numbers as the token page — verdict, $10k impact, exit depth, holder concentration and a Solscan
        QR. Post it with the pool link; the caveat travels with the image.
      </p>

      {problem ? (
        <div className="banner" data-tone="error" style={{ marginTop: 18 }}>
          <span>▲</span>
          <div>{problem}</div>
        </div>
      ) : (
        <div className="panel" style={{ marginTop: 20, padding: 12 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/api/brief/${address}?format=png`}
            alt={`Exit report card for ${symbol}`}
            style={{ width: "100%", height: "auto", display: "block", borderRadius: 10 }}
          />
        </div>
      )}

      <p className="tiny dim" style={{ marginTop: 14 }}>
        <DataAttribution />
      </p>
    </div>
  );
}
