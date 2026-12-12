import { TIER_THRESHOLDS, tierForTierCredits } from "@resort/contracts";
import type { Tier } from "@resort/contracts";

export const TIER_ORDER = ["SILVER", "GOLD", "PLATINUM", "CHAIRMAN"] as const satisfies readonly Tier[];

export type TierProgress = {
  tier: Tier;
  nextTier: Tier | null;
  currentThreshold: number;
  nextThreshold: number | null;
  progressPct: number;
  remainingToNext: number;
};

/** Progress inside the member's current band, derived from rolling tier credits. */
export function tierProgress(tierCredits: number): TierProgress {
  const tier = tierForTierCredits(tierCredits);
  const index = TIER_ORDER.indexOf(tier);
  const currentThreshold = TIER_THRESHOLDS[tier];
  const nextTier = TIER_ORDER[index + 1] ?? null;

  if (!nextTier) {
    return {
      tier,
      nextTier: null,
      currentThreshold,
      nextThreshold: null,
      progressPct: 100,
      remainingToNext: 0,
    };
  }

  const nextThreshold = TIER_THRESHOLDS[nextTier];
  const earnedInBand = Math.max(0, tierCredits - currentThreshold);
  const span = nextThreshold - currentThreshold;

  return {
    tier,
    nextTier,
    currentThreshold,
    nextThreshold,
    progressPct: Math.min(100, Math.round((earnedInBand / span) * 100)),
    remainingToNext: Math.max(0, nextThreshold - tierCredits),
  };
}

export type BoostBand = {
  key: "rescue" | "push" | "fill";
  label: string;
  multiplierBps: number;
};

/**
 * Highest matching band wins; the ladder is checked from the deepest cut so
 * `< 35` reports 3x instead of falling through to the wider `< 70` band.
 */
export function boostBandForOccupancy(occupancyPct: number): BoostBand | null {
  if (!Number.isFinite(occupancyPct) || occupancyPct < 0 || occupancyPct > 100) return null;
  if (occupancyPct < 35) return { key: "rescue", label: "Rescue", multiplierBps: 30_000 };
  if (occupancyPct < 50) return { key: "push", label: "Push", multiplierBps: 20_000 };
  if (occupancyPct < 70) return { key: "fill", label: "Fill", multiplierBps: 15_000 };
  return null;
}

export function formatMultiplier(multiplierBps: number): string {
  const multiplier = multiplierBps / 10_000;
  return `×${multiplier.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}
