import type { Metadata } from "next";
import "./globals.css";
import { SiteHeader } from "@/components/site-header";
import { DataAttribution } from "@/components/data-attribution";
import { dataMode } from "@/lib/providers";

export const metadata: Metadata = {
  title: "Tidepool — The Exit Ledger",
  description:
    "A broadsheet on Solana exit liquidity. Tidepool prices a $10,000 sell against real DEX depth and publishes the tokens where the tape has no door.",
  openGraph: {
    title: "Tidepool — The Exit Ledger",
    description: "A quote is not a door. The $10k exit test for Solana's long tail.",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const mode = dataMode();
  return (
    <html lang="en">
      <body>
        <SiteHeader />
        <main>{children}</main>
        <footer className="footer">
          <div className="shell">
            <div>
              <div className="footer-brand">
                Tidepool
                <small>The Exit Ledger · an independent broadsheet</small>
              </div>
              <div style={{ marginTop: 12 }}>
                {mode === "mock" ? "MOCK FIXTURES — NOT MARKET DATA. " : "Estimates, not quotes. "}
                Built 1–15 Dec 2026 for the Coingecko Long Tail hackathon.
              </div>
            </div>
            <div style={{ maxWidth: 560 }}>
              <DataAttribution />
              <div style={{ marginTop: 8, opacity: 0.65 }}>
                Every figure carries its source and timestamp. The model is constant-product arithmetic on pool
                reserves; it cannot see split routes, concentrated ranges or the trade you have not made yet.
              </div>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
