/** Shared, process-wide record of which upstream source last answered. */
import type { SourceStatus } from "@/lib/types";

interface SourceRegistry {
  sources: Map<string, SourceStatus>;
}

const globalRef = globalThis as typeof globalThis & { __tidepoolSources?: SourceRegistry };

function registry(): SourceRegistry {
  globalRef.__tidepoolSources ??= { sources: new Map() };
  return globalRef.__tidepoolSources;
}

export function recordSource(status: SourceStatus): void {
  registry().sources.set(`${status.kind}:${status.name}`, status);
}

export function listSources(): SourceStatus[] {
  return [...registry().sources.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function resetSources(): void {
  registry().sources.clear();
}
