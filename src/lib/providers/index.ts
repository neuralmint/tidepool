/** Runtime data mode and the single entry point the UI uses for market data. */
import type { DataMode, DiscoveryResult, SourceStatus, TokenDetail } from "@/lib/types";
import { loadDiscovery } from "@/lib/discovery";
import { loadTokenDetail, type DetailBundle } from "@/lib/detail";
import { mockDetail, mockDiscovery } from "@/lib/providers/mock";
import { listSources } from "@/lib/sources";

export function dataMode(): DataMode {
  return process.env.TIDEPOOL_MODE === "mock" ? "mock" : "live";
}

export async function loadDiscoveryData(): Promise<DiscoveryResult> {
  if (dataMode() === "mock") return mockDiscovery();
  return loadDiscovery();
}

export interface MockTokenDetail {
  detail: TokenDetail;
  sources: SourceStatus[];
  warnings: string[];
}

export async function loadTokenData(address: string): Promise<DetailBundle> {
  if (dataMode() === "mock") {
    const detail = mockDetail(address);
    if (!detail) throw new Error("Token not present in the mock fixture set.");
    return {
      detail,
      sources: listSources(),
      warnings: ["Mock mode: every value on this page is synthetic fixture data."],
    };
  }
  return loadTokenDetail(address);
}
