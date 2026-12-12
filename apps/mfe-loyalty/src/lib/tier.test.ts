import { describe, expect, it } from "vitest";

import { boostBandForOccupancy, formatMultiplier, tierProgress } from "./tier.js";

describe("tierProgress", () => {
  it("reports Silver at zero and the Gold threshold", () => {
    const silver = tierProgress(0);
    expect(silver.tier).toBe("SILVER");
    expect(silver.nextTier).toBe("GOLD");
    expect(silver.progressPct).toBe(0);

    const half = tierProgress(12_500);
    expect(half.tier).toBe("SILVER");
    expect(half.progressPct).toBe(50);
  });

  it("reports in-band progress for Gold", () => {
    const gold = tierProgress(50_000);
    expect(gold.tier).toBe("GOLD");
    expect(gold.currentThreshold).toBe(25_000);
    expect(gold.nextThreshold).toBe(75_000);
    expect(gold.progressPct).toBe(50);
    expect(gold.remainingToNext).toBe(25_000);
  });

  it("caps the top tier at 100%", () => {
    const top = tierProgress(500_000);
    expect(top.tier).toBe("CHAIRMAN");
    expect(top.nextTier).toBeNull();
    expect(top.progressPct).toBe(100);
    expect(top.remainingToNext).toBe(0);
  });
});

describe("boostBandForOccupancy", () => {
  it("uses the tightest band", () => {
    expect(boostBandForOccupancy(32)?.multiplierBps).toBe(30_000);
    expect(boostBandForOccupancy(48)?.multiplierBps).toBe(20_000);
    expect(boostBandForOccupancy(65)?.multiplierBps).toBe(15_000);
    expect(boostBandForOccupancy(80)).toBeNull();
  });

  it("rejects impossible occupancy", () => {
    expect(boostBandForOccupancy(-1)).toBeNull();
    expect(boostBandForOccupancy(101)).toBeNull();
    expect(boostBandForOccupancy(Number.NaN)).toBeNull();
  });

  it("formats multipliers for the badge", () => {
    expect(formatMultiplier(30_000)).toBe("×3");
    expect(formatMultiplier(15_000)).toBe("×1.5");
  });
});
