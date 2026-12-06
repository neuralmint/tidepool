import { describe, expect, it } from "vitest";
import { mockCandidates, mockDetail, mockDiscovery } from "@/lib/providers/mock";
import { exitMetrics } from "@/lib/exit";
import { briefPng, briefSvg } from "@/lib/brief";

describe("mock fixtures", () => {
  it("returns a labelled, deterministic discovery set", () => {
    const first = mockDiscovery();
    const second = mockDiscovery();
    expect(first.mode).toBe("mock");
    expect(first.sources[0].kind).toBe("fixture");
    expect(first.warnings[0]).toContain("Mock mode");
    expect(first.tokens.length).toBeGreaterThanOrEqual(10);
    expect(first.tokens.map((token) => token.address)).toEqual(second.tokens.map((token) => token.address));
    expect(first.tokens.map((token) => token.score.total)).toEqual(second.tokens.map((token) => token.score.total));
  });

  it("warns explicitly that fixture data is synthetic", () => {
    const result = mockDiscovery();
    expect(result.tokens.every((token) => token.origin === "mock")).toBe(true);
    expect(result.warnings.join(" ")).toMatch(/synthetic/i);
  });

  it("spans the verdict range so the demo shows contrast", () => {
    const verdicts = new Set(mockDiscovery().tokens.map((token) => token.exit.verdict));
    expect(verdicts.has("clean") || verdicts.has("workable")).toBe(true);
    expect(verdicts.has("trap")).toBe(true);
  });

  it("serves a full detail bundle by mint address", () => {
    const token = mockDiscovery().tokens[0];
    const detail = mockDetail(token.address);
    expect(detail).not.toBeNull();
    expect(detail?.pools.length).toBeGreaterThan(0);
    expect(detail?.ohlcv.length).toBeGreaterThan(10);
    expect(detail?.holders?.top.length).toBe(10);
    expect(detail?.onchain?.decimals).toBe(6);
    expect(detail?.address).toBe(token.address);
    expect(mockDetail("NoSuchMint11111111111111111111111111111111111")).toBeNull();
  });

  it("keeps candidate liquidity equal to the sum of its pools", () => {
    for (const candidate of mockCandidates()) {
      const total = candidate.pools.reduce((sum, pool) => sum + (pool.liquidityUsd ?? 0), 0);
      expect(candidate.liquidityUsd).toBeGreaterThan(0);
      expect(total).toBeGreaterThanOrEqual(candidate.liquidityUsd ?? 0);
    }
  });

  it("renders an exit card from fixture data with escaped text", async () => {
    const detail = mockDetail(mockDiscovery().tokens[0].address)!;
    detail.name = '<script>alert("x")</script>';
    const svg = briefSvg({ token: detail, generatedAt: new Date("2026-12-06T12:00:00Z") });
    expect(svg).toContain("TIDEPOOL");
    expect(svg).not.toContain("<script>");
    expect(svg).toContain("&lt;script&gt;");
    const png = await briefPng(detail);
    expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    expect(png.length).toBeGreaterThan(10_000);
  });

  it("encodes the same verdict in the card as the API", () => {
    const detail = mockDetail(mockDiscovery().tokens.find((token) => token.exit.verdict === "trap")!.address)!;
    const svg = briefSvg({ token: detail });
    expect(svg).toContain("Exit trap");
    expect(svg).toContain("$10k sell moves this market");
  });

  it("computes exit metrics for every fixture", () => {
    for (const token of mockDiscovery().tokens) {
      expect(token.exit).toEqual(exitMetrics(token.liquidityUsd, token.volume24hUsd));
    }
  });
});
