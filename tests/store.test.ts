import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { mutateStore, readStore } from "@/lib/store";
import type { WatchItem } from "@/lib/types";

let dir: string;

function item(address: string): WatchItem {
  return {
    address,
    symbol: "TEST",
    name: "Test",
    imageUrl: null,
    poolAddress: null,
    addedAt: new Date().toISOString(),
    baseline: {
      priceUsd: 1,
      liquidityUsd: 100_000,
      volume24hUsd: 50_000,
      score: 55,
      riskLevel: "low",
      top10Pct: 25,
      capturedAt: new Date().toISOString(),
    },
    lastCheckedAt: null,
    notes: null,
  };
}

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "tidepool-store-"));
  process.env.TIDEPOOL_DATA_DIR = dir;
});

afterEach(async () => {
  delete process.env.TIDEPOOL_DATA_DIR;
  await rm(dir, { recursive: true, force: true });
});

describe("watchlist store", () => {
  it("starts empty with default rules", async () => {
    const store = await readStore();
    expect(store.watchlist).toEqual([]);
    expect(store.rules.pumpPct).toBe(25);
  });

  it("persists watchlist mutations atomically", async () => {
    await mutateStore((store) => {
      store.watchlist.push(item("TokenA111111111111111111111111111111111111111"));
    });
    await mutateStore((store) => {
      store.watchlist.push(item("TokenB111111111111111111111111111111111111111"));
    });
    const store = await readStore();
    expect(store.watchlist.map((entry) => entry.address)).toEqual([
      "TokenA111111111111111111111111111111111111111",
      "TokenB111111111111111111111111111111111111111",
    ]);
  });

  it("serialises concurrent read-modify-write cycles", async () => {
    const addresses = [
      "TokenA111111111111111111111111111111111111111",
      "TokenB111111111111111111111111111111111111111",
      "TokenC111111111111111111111111111111111111111",
    ];
    await Promise.all(
      addresses.map((address) =>
        mutateStore(async (store) => {
          // Yield inside the mutation so an unserialised implementation would
          // observe a stale snapshot and lose writes.
          await Promise.resolve();
          store.watchlist.push(item(address));
        }),
      ),
    );
    const store = await readStore();
    expect(store.watchlist).toHaveLength(3);
    expect(new Set(store.watchlist.map((entry) => entry.address)).size).toBe(3);
  });

  it("caps stored alerts at 300", async () => {
    const alert = (index: number) => ({
      id: `a-${index}`,
      address: "TokenA111111111111111111111111111111111111111",
      symbol: "TEST",
      kind: "price-pump" as const,
      severity: "warn" as const,
      title: "pump",
      detail: "",
      value: 1,
      createdAt: new Date().toISOString(),
    });
    await mutateStore((store) => {
      store.alerts = Array.from({ length: 340 }, (_, index) => alert(index));
    });
    expect((await readStore()).alerts).toHaveLength(300);
    expect((await readStore()).alerts[0].id).toBe("a-0");
  });

  it("returns defaults when no store file exists", async () => {
    expect(await readStore()).toMatchObject({ version: 1, watchlist: [] });
  });

  it("recovers from a corrupt store file", async () => {
    await writeFile(path.join(dir, "store.json"), "{not json", "utf8");
    const store = await readStore();
    expect(store.watchlist).toEqual([]);
    expect(store.rules.pumpPct).toBe(25);
  });
});
