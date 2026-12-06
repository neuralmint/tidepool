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
    <div className="shell page" style={{ maxWidth: 1180 }}>
      <div className="masthead-row" style={{ marginTop: 22 }}>
        <span>The Exit Ledger · poster</span>
        <span className="red">Made to travel</span>
        <span>{symbol}</span>
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 20, flexWrap: "wrap", marginTop: 20 }}>
        <div>
          <h1 className="hero-display" style={{ fontSize: "clamp(48px, 8vw, 104px)", margin: 0 }}>
            <span className="display-kicker">One image, one verdict, one number</span>
            <span className="display-word">
              THE<br />POSTER<span className="red">.</span>
            </span>
          </h1>
          <p className="muted" style={{ maxWidth: 660, marginTop: 12 }}>
            Generated server-side from the same numbers as the exit report — verdict, $10k impact, exit depth, holder
            concentration and a Solscan QR. Post it with the pool link; the caveat travels with the image.
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <a className="btn btn-primary" href={`/api/brief/${address}?format=png`} download={`tidepool-${symbol}-exit-poster.png`}>
            Download PNG
          </a>
          <a className="btn btn-sm" href={`/api/brief/${address}?format=svg`} target="_blank" rel="noreferrer">
            Open SVG
          </a>
          <a className="btn btn-sm" href={`/api/brief/${address}?format=json`} target="_blank" rel="noreferrer">
            JSON
          </a>
          <Link className="btn btn-sm" href={`/token/${address}`}>
            ← Exit report
          </Link>
        </div>
      </div>

      {problem ? (
        <div className="banner" data-tone="error" style={{ marginTop: 20 }}>
          <span>▲</span>
          <div>{problem}</div>
        </div>
      ) : (
        <div className="poster-stage">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/brief/${address}?format=png`} alt={`Exit poster for ${symbol}`} />
          <div className="poster-note">
            <span>1200 × 640 · PNG / SVG / JSON · server-rendered from live report data</span>
            <span className="red">Estimate, not a quote · Data provided by CoinGecko</span>
          </div>
        </div>
      )}

      <div className="detail-grid" style={{ marginTop: 24 }}>
        <div className="panel">
          <div className="panel-head">
            <h3>How to use it</h3>
            <span className="hint">protest-poster rules</span>
          </div>
          <p style={{ marginTop: 0, fontSize: 14 }}>
            The poster puts the verdict and the number in the reader&apos;s face before any chart. It is not a dashboard
            card: no gradients, no badges pretending to be a product, no number without its caveat.
          </p>
          <p style={{ marginBottom: 0, fontSize: 14 }}>
            Post it next to the pool link or the token page. The QR opens the mint on Solscan; the attribution stays
            inside the frame.
          </p>
        </div>
        <div className="ticket">
          <div className="ticket-row">
            <span>FORMAT</span>
            <span>PNG · SVG · JSON</span>
          </div>
          <div className="ticket-row">
            <span>SIZE</span>
            <span>1200 × 640</span>
          </div>
          <div className="ticket-row">
            <span>DATA</span>
            <span>CoinGecko · Solana</span>
          </div>
          <div className="ticket-row">
            <span>CAVEAT</span>
            <span>ON THE IMAGE</span>
          </div>
          <div style={{ marginTop: 8, fontSize: 11, lineHeight: 1.45 }}>
            <DataAttribution compact />
          </div>
        </div>
      </div>
    </div>
  );
}
