import { describe, expect, it } from "vitest";

import { DEFAULT_TIER_THRESHOLDS, boostBandForOccupancy, formatMultiplier, tierProgress } from "./tier.js";

const CUSTOM_TIERS = [
  { name: "SILVER", minTierCredits: 0 },
  { name: "RUBY", minTierCredits: 10_000 },
  { name: "OBSIDIAN", minTierCredits: 50_000 },
] as const;

describe("tierProgress", () => {
  it("uses the seeded ladder when no config is loaded", () => {
    expect(DEFAULT_TIER_THRESHOLDS.map((tier) => tier.name)).toEqual([
      "SILVER",
      "GOLD",
      "PLATINUM",
      "CHAIRMAN",
    ]);

    const silver = tierProgress(0);
    expect(silver.tier).toBe("SILVER");
    expect(silver.nextTier).toBe("GOLD");
    expect(silver.currentThreshold).toBe(0);
    expect(silver.nextThreshold).toBe(25_000);
    expect(silver.progressPct).toBe(0);

    const half = tierProgress(12_500);
    expect(half.tier).toBe("SILVER");
    expect(half.progressPct).toBe(50);
  });

  it("reports in-band progress for Gold on the seeded ladder", () => {
    const gold = tierProgress(50_000);
    expect(gold.tier).toBe("GOLD");
    expect(gold.currentThreshold).toBe(25_000);
    expect(gold.nextThreshold).toBe(75_000);
    expect(gold.progressPct).toBe(50);
    expect(gold.remainingToNext).toBe(25_000);
  });

  it("classifies against a custom ladder regardless of input order", () => {
    const shuffled = [CUSTOM_TIERS[2], CUSTOM_TIERS[0], CUSTOM_TIERS[1]];
    const ruby = tierProgress(30_000, shuffled);

    expect(ruby.tier).toBe("RUBY");
    expect(ruby.nextTier).toBe("OBSIDIAN");
    expect(ruby.currentThreshold).toBe(10_000);
    expect(ruby.nextThreshold).toBe(50_000);
    expect(ruby.progressPct).toBe(50);
    expect(ruby.remainingToNext).toBe(20_000);
  });

  it("holds the lowest rung for credits below the first threshold", () => {
    const ladder = [
      { name: "RUBY", minTierCredits: 10_000 },
      { name: "OBSIDIAN", minTierCredits: 50_000 },
    ];
    const below = tierProgress(5_000, ladder);

    expect(below.tier).toBe("RUBY");
    expect(below.nextTier).toBe("OBSIDIAN");
    expect(below.progressPct).toBe(0);
    expect(below.remainingToNext).toBe(45_000);
  });

  it("switches tier on the exact threshold boundary", () => {
    const atRuby = tierProgress(10_000, CUSTOM_TIERS);
    expect(atRuby.tier).toBe("RUBY");
    expect(atRuby.progressPct).toBe(0);
    expect(atRuby.remainingToNext).toBe(40_000);

    const atGold = tierProgress(25_000);
    expect(atGold.tier).toBe("GOLD");
    expect(atGold.currentThreshold).toBe(25_000);

    const atObsidian = tierProgress(50_000, CUSTOM_TIERS);
    expect(atObsidian.tier).toBe("OBSIDIAN");
    expect(atObsidian.nextTier).toBeNull();
  });

  it("caps the top tier at 100%", () => {
    const top = tierProgress(500_000);
    expect(top.tier).toBe("CHAIRMAN");
    expect(top.nextTier).toBeNull();
    expect(top.progressPct).toBe(100);
    expect(top.remainingToNext).toBe(0);
  });

  it("keeps a stored tier the ladder no longer lists out of classification", () => {
    // The badge renders the wallet's stored string; only progress reads the
    // ladder, so a renamed/removed tier cannot blank the hero.
    const wallet = { tier: "DIAMOND", tierCredits: 30_000 };
    const progress = tierProgress(wallet.tierCredits, CUSTOM_TIERS);

    expect(wallet.tier).toBe("DIAMOND");
    expect(progress.tier).toBe("RUBY");
    expect(progress.nextTier).toBe("OBSIDIAN");
  });

  it("collapses duplicate thresholds and drops junk rows", () => {
    const noisy = [
      { name: "RUBY", minTierCredits: 0 },
      { name: "GOLD", minTierCredits: 25_000 },
      { name: "ALT_GOLD", minTierCredits: 25_000 },
      { name: "  ", minTierCredits: 40_000 },
      { name: "BROKEN", minTierCredits: Number.NaN },
      { name: "NEGATIVE", minTierCredits: -1 },
    ];
    const progress = tierProgress(0, noisy);

    expect(progress.tier).toBe("RUBY");
    expect(progress.nextTier).toBe("GOLD");
    expect(progress.nextThreshold).toBe(25_000);
    expect(progress.progressPct).toBe(0);
  });

  it("falls back to the seed for an empty config", () => {
    const empty = tierProgress(0, []);
    expect(empty.tier).toBe("SILVER");
    expect(empty.nextThreshold).toBe(25_000);
  });

  it("never returns NaN for junk credits", () => {
    const progress = tierProgress(Number.NaN, CUSTOM_TIERS);
    expect(Number.isFinite(progress.progressPct)).toBe(true);
    expect(Number.isFinite(progress.remainingToNext)).toBe(true);
    expect(progress.tier).toBe("SILVER");
    expect(progress.progressPct).toBe(0);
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
