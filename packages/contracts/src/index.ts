import { z } from "zod";

/** Shared vocabulary. Every boundary (BFF, worker, UI) imports these, never a copy. */

export const propertyStatusSchema = z.enum(["ACTIVE", "PAUSED", "ARCHIVED"]);
export type PropertyStatus = z.infer<typeof propertyStatusSchema>;

export const tierSchema = z.enum(["SILVER", "GOLD", "PLATINUM", "CHAIRMAN"]);
export type Tier = z.infer<typeof tierSchema>;

export const earnCategorySchema = z.enum([
  "ROOM",
  "DINING",
  "SHOW",
  "TABLE",
  "SPA",
  "GAMING",
  "PROMO",
  "COMP",
]);
export type EarnCategory = z.infer<typeof earnCategorySchema>;

/**
 * Categories a low-occupancy boost may apply to.
 * GAMING is deliberately absent: paying extra to gamble at a struggling
 * property contradicts the responsible-gaming requirement.
 */
export const boostableCategorySchema = z.enum(["ROOM", "DINING", "SHOW", "TABLE", "SPA"]);
export type BoostableCategory = z.infer<typeof boostableCategorySchema>;

export const ledgerSourceSchema = z.enum([
  "GAMING",
  "ROOM",
  "DINING",
  "SHOW",
  "TABLE",
  "SPA",
  "PROMO",
  "COMP",
  "REFUND",
]);
export type LedgerSource = z.infer<typeof ledgerSourceSchema>;

export const entryTypeSchema = z.enum(["CREDIT", "DEBIT"]);
export type EntryType = z.infer<typeof entryTypeSchema>;

/** Rolling 12-month tier credits required to hold a tier. */
export const TIER_THRESHOLDS: Record<Tier, number> = {
  SILVER: 0,
  GOLD: 25_000,
  PLATINUM: 75_000,
  CHAIRMAN: 200_000,
};

/** 100 bps = 1 point per $1. 10 pts/$1 = 1000. */
export const BASE_RATE_BPS = 1_000;

/** 10_000 multiplier_bps = 1x. Hard cap is 3x. */
export const MAX_BOOST_MULTIPLIER_BPS = 30_000;

export function isBoostable(category: EarnCategory): boolean {
  return boostableCategorySchema.safeParse(category).success;
}

export function tierForTierCredits(tierCredits: number): Tier {
  if (tierCredits >= TIER_THRESHOLDS.CHAIRMAN) return "CHAIRMAN";
  if (tierCredits >= TIER_THRESHOLDS.PLATINUM) return "PLATINUM";
  if (tierCredits >= TIER_THRESHOLDS.GOLD) return "GOLD";
  return "SILVER";
}
