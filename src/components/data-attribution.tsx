import { coinGeckoConfigured } from "@/lib/providers/coingecko";

/**
 * Attribution strings required by the Coingecko Long Tail hackathon guide.
 * Keyed mode credits the API; keyless mode credits GeckoTerminal's public data.
 */
export function DataAttribution({ compact = false }: { compact?: boolean }) {
  const keyed = coinGeckoConfigured();
  return (
    <span className="attribution">
      Data provided by{" "}
      <a href="https://www.coingecko.com" target="_blank" rel="noreferrer">
        CoinGecko
      </a>
      {keyed ? (
        <>
          {" · "}Powered by{" "}
          <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">
            CoinGecko API
          </a>
        </>
      ) : (
        <>
          {" · "}On-chain data provided by{" "}
          <a href="https://www.geckoterminal.com" target="_blank" rel="noreferrer">
            GeckoTerminal
          </a>
        </>
      )}
      {compact ? null : (
        <>
          {" · "}Onchain reads via Solana RPC · Holder labels by RugCheck. Not affiliated with or endorsed by CoinGecko.
        </>
      )}
    </span>
  );
}
