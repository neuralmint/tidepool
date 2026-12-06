import type { Metadata } from "next";
import "./globals.css";
import { SiteHeader } from "@/components/site-header";
import { DataAttribution } from "@/components/data-attribution";
import { dataMode } from "@/lib/providers";

export const metadata: Metadata = {
  title: "Tidepool — Solana exit intelligence",
  description:
    "Tidepool measures what a $10,000 exit actually costs across Solana's long tail, using CoinGecko DEX and market data plus Solana onchain reads.",
  openGraph: {
    title: "Tidepool — Solana exit intelligence",
    description: "A $10k exit test for every long-tail Solana token.",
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
          <div className="shell" style={{ display: "flex", gap: 18, justifyContent: "space-between", flexWrap: "wrap", width: "100%" }}>
            <div>
              <DataAttribution />
            </div>
            <div>
              {mode === "mock" ? "Mock fixture data — not market data. " : "Estimates, not quotes. "}
              Built 1–15 Dec 2026 for the Coingecko Long Tail hackathon.
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
