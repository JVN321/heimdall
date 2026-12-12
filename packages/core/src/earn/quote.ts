import type { EarnCategory, Tier } from "@resort/contracts";
import { MAX_BOOST_MULTIPLIER_BPS, isBoostable } from "@resort/contracts";

/**
 * Pure earning math. No I/O, no clock — the caller resolves active rows and
 * passes `at`. The same function powers the quote on the booking screen and the
 * commit inside the Postgres transaction, which is why they cannot drift.
 *
 * Units: 100 bps = 1 point per $1. 10_000 multiplier bps = 1x.
 */

export type EarnRuleInput = {
  id: string;
  category: EarnCategory;
  baseRateBps: number;
  tierBonus: Partial<Record<Tier, number>>;
  validFrom: Date;
  validTo: Date | null;
};

export type BoostBandInput = {
  id: string;
  occupancyBelowPct: number;
  multiplierBps: number;
  validFrom: Date;
  validTo: Date | null;
};

export type EarnThresholdInput = {
  id: string;
  category: EarnCategory;
  minAmountCents: number;
  bonusPoints: number;
  validFrom: Date;
  validTo: Date | null;
};

export type EarnQuote = {
  /** Points at the base rate only. */
  basePoints: number;
  /** Extra points from the member's tier. */
  tierBonusPoints: number;
  /** Extra points from the property boost (already multiplied). */
  boostPoints: number;
  /** Flat bonus from a spend threshold. */
  thresholdBonus: number;
  totalPoints: number;
  multiplierBps: number;
  boostLabel: string | null;
  boostExhausted: boolean;
  ruleId: string;
  bandId: string | null;
  thresholdId: string | null;
};

const BPS_PER_POINT = 10_000; // cents * bps / 10_000 = points at 1x
const MULTIPLIED_DIVISOR = 100_000_000; // cents * bps * multiplier_bps / 1e8

function isActive(row: { validFrom: Date; validTo: Date | null }, at: Date): boolean {
  return row.validFrom.getTime() <= at.getTime() && (row.validTo === null || row.validTo.getTime() > at.getTime());
}

/** Latest-started active rule for the category. */
export function pickRule(
  rules: readonly EarnRuleInput[],
  category: EarnCategory,
  at: Date,
): EarnRuleInput | null {
  const active = rules
    .filter((r) => r.category === category && isActive(r, at))
    .sort((a, b) => b.validFrom.getTime() - a.validFrom.getTime());
  return active[0] ?? null;
}

/**
 * Tightest matching band: the smallest occupancy threshold still above the
 * current occupancy. Bands are never cumulative; 3x is the cap.
 */
export function pickBoostBand(
  bands: readonly BoostBandInput[],
  occupancyPct: number,
  at: Date,
): BoostBandInput | null {
  const active = bands
    .filter((b) => isActive(b, at) && occupancyPct < b.occupancyBelowPct)
    .sort((a, b) => a.occupancyBelowPct - b.occupancyBelowPct);
  return active[0] ?? null;
}

/** Highest threshold the spend crosses. */
export function pickThreshold(
  thresholds: readonly EarnThresholdInput[],
  category: EarnCategory,
  amountCents: number,
  at: Date,
): EarnThresholdInput | null {
  const active = thresholds
    .filter((t) => t.category === category && isActive(t, at) && amountCents >= t.minAmountCents)
    .sort((a, b) => b.minAmountCents - a.minAmountCents);
  return active[0] ?? null;
}

export type QuoteEarnInput = {
  category: EarnCategory;
  amountCents: number;
  tier: Tier;
  rule: EarnRuleInput;
  band?: BoostBandInput | null;
  threshold?: EarnThresholdInput | null;
  /** Optional promo budget left for the property today, in points. */
  budgetRemainingPoints?: number | null;
};

export function quoteEarn(input: QuoteEarnInput): EarnQuote {
  const { category, amountCents, tier, rule } = input;

  if (!Number.isInteger(amountCents) || amountCents <= 0) {
    throw new RangeError("amountCents must be a positive integer");
  }

  const tierBonusBps = rule.tierBonus[tier] ?? 0;
  const basePoints = Math.floor((amountCents * rule.baseRateBps) / BPS_PER_POINT);
  const withTier = Math.floor((amountCents * (rule.baseRateBps + tierBonusBps)) / BPS_PER_POINT);
  const tierBonusPoints = withTier - basePoints;

  // Gaming spend is never boosted, no matter how empty the property is.
  const candidateBand = input.band && isBoostable(category) ? input.band : null;
  const multiplierBps = Math.min(
    candidateBand?.multiplierBps ?? 10_000,
    MAX_BOOST_MULTIPLIER_BPS,
  );

  const multiplied =
    multiplierBps === 10_000
      ? withTier
      : Math.floor((amountCents * (rule.baseRateBps + tierBonusBps) * multiplierBps) / MULTIPLIED_DIVISOR);

  let boostPoints = multiplied - withTier;
  let appliedMultiplier = multiplierBps;
  let appliedBandId = candidateBand?.id ?? null;
  let boostExhausted = false;

  const budget = input.budgetRemainingPoints;
  if (budget !== undefined && budget !== null && boostPoints > budget) {
    // Never promise points the promo budget cannot pay.
    boostPoints = 0;
    appliedMultiplier = 10_000;
    appliedBandId = null;
    boostExhausted = true;
  }

  const thresholdBonus = input.threshold?.bonusPoints ?? 0;
  const totalPoints = withTier + boostPoints + thresholdBonus;

  return {
    basePoints,
    tierBonusPoints,
    boostPoints,
    thresholdBonus,
    totalPoints,
    multiplierBps: appliedMultiplier,
    boostLabel:
      appliedMultiplier > 10_000 ? `${Math.round(appliedMultiplier / 10_000)}x low-occupancy boost` : null,
    boostExhausted,
    ruleId: rule.id,
    bandId: appliedBandId,
    thresholdId: input.threshold?.id ?? null,
  };
}
