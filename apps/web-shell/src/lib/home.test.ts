import { describe, expect, it } from "vitest";

import { defaultLadderIndex, tierProgress } from "./home.js";

describe("tierProgress", () => {
  it("keeps the default four-tier answer", () => {
    expect(tierProgress(0)).toEqual({
      tier: "SILVER",
      nextTier: "GOLD",
      progressPct: 0,
      remainingToNext: 25_000,
      nextThreshold: 25_000,
    });
    expect(tierProgress(12_500)).toMatchObject({
      tier: "SILVER",
      nextTier: "GOLD",
      progressPct: 50,
      remainingToNext: 12_500,
    });
    expect(tierProgress(50_000)).toMatchObject({
      tier: "GOLD",
      nextTier: "PLATINUM",
      progressPct: 50,
    });
    expect(tierProgress(500_000)).toEqual({
      tier: "CHAIRMAN",
      nextTier: null,
      progressPct: 100,
      remainingToNext: 0,
      nextThreshold: null,
    });
  });

  it("never resolves a custom tier name to a threshold", () => {
    expect(defaultLadderIndex("Ambassador")).toBe(-1);
    expect(defaultLadderIndex(" gold ")).toBe(1);
  });

  it("falls back to a settled view for a custom wallet tier", () => {
    expect(tierProgress(300_000, "Ambassador")).toEqual({
      tier: "Ambassador",
      nextTier: null,
      progressPct: 100,
      remainingToNext: 0,
      nextThreshold: null,
    });
  });

  it("survives non-finite credits instead of emitting NaN", () => {
    const progress = tierProgress(Number.NaN);
    expect(Number.isNaN(progress.progressPct)).toBe(false);
    expect(progress.progressPct).toBe(0);
    expect(progress.tier).toBe("SILVER");
  });
});
