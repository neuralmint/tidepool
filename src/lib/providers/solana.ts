/**
 * Solana JSON-RPC client for mint state and holder distribution.
 *
 * Uses the public mainnet endpoint by default (override with SOLANA_RPC_URL).
 * The public endpoint throttles aggressively, so every call is cached, optional
 * enrichment never throws, and the UI labels which source answered.
 */
import { cached } from "@/lib/cache";
import { num } from "@/lib/format";
import { fetchJson } from "@/lib/http";
import { recordSource } from "@/lib/sources";
import type { HolderAccount, HolderReport, OnchainInfo, Origin } from "@/lib/types";

const DEFAULT_RPC = "https://api.mainnet-beta.solana.com";

interface RpcError {
  code: number;
  message: string;
}

interface RpcResponse<T> {
  jsonrpc: string;
  id: number;
  result?: T;
  error?: RpcError;
}

interface ParsedMintAccount {
  context?: { slot?: number };
  value?: {
    data?: {
      parsed?: {
        info?: {
          mintAuthority?: string | null;
          freezeAuthority?: string | null;
          decimals?: number;
          supply?: string;
        };
      };
    };
  } | null;
}

interface LargestAccountsResult {
  context?: { slot?: number };
  value?: Array<{ address: string; amount: string; decimals: number; uiAmount: number | null }>;
}

function rpcUrl(): string {
  return process.env.SOLANA_RPC_URL || DEFAULT_RPC;
}

async function rpcCall<T>(method: string, params: unknown[], timeoutMs = 9_000): Promise<T> {
  const payload = await fetchJson<RpcResponse<T>>(rpcUrl(), {
    method: "POST",
    body: { jsonrpc: "2.0", id: 1, method, params },
    perMinute: 30,
    timeoutMs,
    retries: 1,
    label: `solana ${method}`,
  });
  if (payload.error) throw new Error(`${method}: ${payload.error.message} (${payload.error.code})`);
  if (payload.result === undefined) throw new Error(`${method}: empty result`);
  return payload.result;
}

export interface MintState {
  info: OnchainInfo;
  origin: Origin;
  fetchedAt: string;
}

export async function fetchMintState(mint: string): Promise<MintState> {
  const hit = await cached<OnchainInfo>(
    `solana:mint:${mint}:v2`,
    { ttlMs: 10 * 60_000, staleMs: 24 * 60 * 60 * 1000 },
    async () => {
      const result = await rpcCall<ParsedMintAccount>("getAccountInfo", [mint, { encoding: "jsonParsed" }], 9_000);
      const info = result.value?.data?.parsed?.info;
      if (!info) throw new Error("mint account not parsed");
      const decimals = num(info.decimals);
      const rawSupply = num(info.supply);
      return {
        mintAuthority: info.mintAuthority ?? null,
        freezeAuthority: info.freezeAuthority ?? null,
        supply: rawSupply !== null && decimals !== null ? rawSupply / 10 ** decimals : rawSupply,
        decimals,
        tokenProgram: result.value?.data ? "spl-token" : null,
        slot: result.context?.slot ?? null,
      };
    },
  );
  recordSource({
    name: "Solana RPC (mint state)",
    kind: "solana",
    ok: true,
    origin: hit.stale ? "cache" : "live",
    fetchedAt: hit.fetchedAt,
    note: hit.stale ? "public RPC unavailable — cached mint state" : rpcUrl().replace(/\/\/.*@/, "//"),
  });
  return { info: hit.value, origin: hit.stale ? "cache" : "live", fetchedAt: hit.fetchedAt };
}

/**
 * Top token accounts by balance. Caveat shown in the UI: this on-chain view
 * cannot tell a liquidity pool from a whale, so the risk engine prefers the
 * indexer's labelled distribution when both are available.
 */
export async function fetchLargestAccounts(mint: string, supply: number | null): Promise<HolderReport | null> {
  try {
    const hit = await cached<LargestAccountsResult>(
      `solana:largest:${mint}:v2`,
      { ttlMs: 20 * 60_000, staleMs: 6 * 60 * 60 * 1000 },
      () => rpcCall<LargestAccountsResult>("getTokenLargestAccounts", [mint], 8_000),
    );
    const values = hit.value.value ?? [];
    if (values.length === 0) return null;
    const total = supply ?? values.reduce((sum, account) => sum + (account.uiAmount ?? 0), 0) / 0.6;
    const top: HolderAccount[] = values.slice(0, 20).map((account) => ({
      address: account.address,
      owner: null,
      pct: total && total > 0 ? ((account.uiAmount ?? 0) / total) * 100 : 0,
      uiAmount: account.uiAmount ?? null,
      insider: false,
    }));
    const sumTop = (n: number) => top.slice(0, n).reduce((sum, account) => sum + account.pct, 0);
    recordSource({
      name: "Solana RPC (holders)",
      kind: "solana",
      ok: true,
      origin: hit.stale ? "cache" : "live",
      fetchedAt: hit.fetchedAt,
      note: "top 20 token accounts by balance",
    });
    return {
      source: "solana-rpc",
      label: "Solana RPC · top 20 token accounts",
      top,
      top1Pct: sumTop(1),
      top10Pct: sumTop(10),
      top20Pct: sumTop(20),
      totalHolders: null,
      asOf: hit.fetchedAt,
    };
  } catch (err) {
    recordSource({
      name: "Solana RPC (holders)",
      kind: "solana",
      ok: false,
      origin: "live",
      fetchedAt: null,
      note: err instanceof Error ? err.message : "unavailable",
    });
    return null;
  }
}
