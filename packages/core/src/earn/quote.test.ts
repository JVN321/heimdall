import { describe, expect, it } from "vitest";

import { pickBoostBand, pickRule, pickThreshold, quoteEarn } from "./quote.js";
import type { BoostBandInput, EarnRuleInput, EarnThresholdInput } from "./quote.js";

const at = new Date("2026-12-12T12:00:00Z");

const rule: EarnRuleInput = {
  id: "rule-room",
  category: "ROOM",
  baseRateBps: 100, // 1 pt per $1
  tierBonus: { GOLD: 25, PLATINUM: 50, CHAIRMAN: 100 },
  validFrom: new Date("2026-01-01T00:00:00Z"),
  validTo: null,
};

const band3x: BoostBandInput = {
  id: "band-35",
  occupancyBelowPct: 35,
  multiplierBps: 30_000,
  validFrom: new Date("2026-01-01T00:00:00Z"),
  validTo: null,
};

const threshold1k: EarnThresholdInput = {
  id: "thr-1000",
  category: "ROOM",
  minAmountCents: 100_000,
  bonusPoints: 750,
  validFrom: new Date("2026-01-01T00:00:00Z"),
  validTo: null,
};

describe("quoteEarn", () => {
  it("computes base + tier + boost + threshold with frozen multiplier", () => {
    const quote = quoteEarn({
      category: "ROOM",
      amountCents: 100_000, // $1,000
      tier: "GOLD",
      rule,
      band: band3x,
      threshold: threshold1k,
    });

    expect(quote.basePoints).toBe(1_000);
    expect(quote.tierBonusPoints).toBe(250);
    expect(quote.boostPoints).toBe(2_500);
    expect(quote.thresholdBonus).toBe(750);
    expect(quote.totalPoints).toBe(4_500);
    expect(quote.multiplierBps).toBe(30_000);
    expect(quote.boostLabel).toContain("3x");
  });

  it("never boosts GAMING, even at 32% occupancy", () => {
    const gamingRule: EarnRuleInput = { ...rule, id: "rule-gaming", category: "GAMING", baseRateBps: 100 };
    const quote = quoteEarn({
      category: "GAMING",
      amountCents: 100_000,
      tier: "GOLD",
      rule: gamingRule,
      band: band3x,
    });
    expect(quote.multiplierBps).toBe(10_000);
    expect(quote.boostPoints).toBe(0);
    expect(quote.totalPoints).toBe(1_250);
  });

  it("drops the boost when the promo budget cannot cover it", () => {
    const quote = quoteEarn({
      category: "ROOM",
      amountCents: 100_000,
      tier: "GOLD",
      rule,
      band: band3x,
      budgetRemainingPoints: 100,
    });
    expect(quote.boostExhausted).toBe(true);
    expect(quote.boostPoints).toBe(0);
    expect(quote.totalPoints).toBe(1_250);
    expect(quote.bandId).toBeNull();
  });

  it("floors to whole points (no fractional sweep)", () => {
    const quote = quoteEarn({ category: "ROOM", amountCents: 999, tier: "SILVER", rule });
    expect(quote.basePoints).toBe(9);
    expect(quote.totalPoints).toBe(9);
  });

  it("rejects zero or negative spend instead of returning a negative ledger row", () => {
    expect(() => quoteEarn({ category: "ROOM", amountCents: 0, tier: "SILVER", rule })).toThrow(
      RangeError,
    );
    expect(() => quoteEarn({ category: "ROOM", amountCents: -100, tier: "SILVER", rule })).toThrow(
      RangeError,
    );
  });
});

describe("band and threshold selection", () => {
  const bands: BoostBandInput[] = [
    { id: "b70", occupancyBelowPct: 70, multiplierBps: 15_000, validFrom: rule.validFrom, validTo: null },
    { id: "b50", occupancyBelowPct: 50, multiplierBps: 20_000, validFrom: rule.validFrom, validTo: null },
    { id: "b35", occupancyBelowPct: 35, multiplierBps: 30_000, validFrom: rule.validFrom, validTo: null },
  ];

  it("picks the tightest matching band, never a sum", () => {
    expect(pickBoostBand(bands, 32, at)?.id).toBe("b35");
    expect(pickBoostBand(bands, 48, at)?.id).toBe("b50");
    expect(pickBoostBand(bands, 65, at)?.id).toBe("b70");
    expect(pickBoostBand(bands, 80, at)).toBeNull();
  });

  it("ignores expired and future bands", () => {
    const expired: BoostBandInput = { ...band3x, id: "old", validTo: new Date("2026-06-01T00:00:00Z") };
    const future: BoostBandInput = { ...band3x, id: "next", validFrom: new Date("2027-01-01T00:00:00Z") };
    expect(pickBoostBand([expired, future], 10, at)).toBeNull();
  });

  it("picks the highest crossed spend threshold", () => {
    const thresholds: EarnThresholdInput[] = [
      { ...threshold1k, id: "t500", minAmountCents: 50_000, bonusPoints: 250 },
      threshold1k,
      { ...threshold1k, id: "t2500", minAmountCents: 250_000, bonusPoints: 2_000 },
    ];
    expect(pickThreshold(thresholds, "ROOM", 120_000, at)?.id).toBe("thr-1000");
    expect(pickThreshold(thresholds, "ROOM", 40_000, at)).toBeNull();
  });

  it("picks the latest valid rule for the category", () => {
    const oldRule: EarnRuleInput = { ...rule, id: "old", validFrom: new Date("2025-01-01T00:00:00Z") };
    const newRule: EarnRuleInput = { ...rule, id: "new", validFrom: new Date("2026-12-01T00:00:00Z") };
    expect(pickRule([oldRule, newRule], "ROOM", at)?.id).toBe("new");
  });
});
