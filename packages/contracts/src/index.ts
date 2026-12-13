import { z } from "zod";

/** Shared vocabulary. Every boundary (BFF, worker, UI) imports these, never a copy. */

export const propertyStatusSchema = z.enum(["ACTIVE", "PAUSED", "ARCHIVED"]);
export type PropertyStatus = z.infer<typeof propertyStatusSchema>;

/**
 * Tier names are configured per group (`loyalty_tiers`), so the label is an
 * open string, not a closed union. The seed ladder below is only the default.
 */
export const tierSchema = z.string();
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

/** One rung of a group's loyalty ladder. Names are normalised to uppercase. */
export type TierConfig = { name: string; minTierCredits: number };

/** The ladder every group starts with; admins may add, rename or remove rungs. */
export const DEFAULT_TIER_CONFIGS: readonly TierConfig[] = [
  { name: "SILVER", minTierCredits: 0 },
  { name: "GOLD", minTierCredits: 25_000 },
  { name: "PLATINUM", minTierCredits: 75_000 },
  { name: "CHAIRMAN", minTierCredits: 200_000 },
];

/** Tier credits required to hold a rung on the default ladder. */
export const TIER_THRESHOLDS: Record<string, number> = Object.fromEntries(
  DEFAULT_TIER_CONFIGS.map((tier) => [tier.name, tier.minTierCredits]),
);

/** 100 bps = 1 point per $1. 10 pts/$1 = 1000. */
export const BASE_RATE_BPS = 1_000;

/** 10_000 multiplier_bps = 1x. Hard cap is 3x. */
export const MAX_BOOST_MULTIPLIER_BPS = 30_000;

export function isBoostable(category: EarnCategory): boolean {
  return boostableCategorySchema.safeParse(category).success;
}

/**
 * Highest configured threshold at or below the member's tier credits.
 * Members below the lowest rung still hold that rung; no ladder configured
 * means today's Silver/Gold/Platinum/Chairman defaults.
 */
export function tierForTierCredits(tierCredits: number, tiers?: readonly TierConfig[]): string {
  const configured = (tiers ?? []).filter(
    (tier) =>
      typeof tier.name === "string" &&
      tier.name.trim().length > 0 &&
      Number.isFinite(tier.minTierCredits) &&
      tier.minTierCredits >= 0,
  );
  const ladder = (configured.length > 0 ? configured : DEFAULT_TIER_CONFIGS)
    .map((tier) => ({ name: tier.name.trim(), minTierCredits: tier.minTierCredits }))
    .sort((a, b) => a.minTierCredits - b.minTierCredits);

  const lowest = ladder[0];
  if (!lowest) return "SILVER";

  const credits = Number.isFinite(tierCredits) ? tierCredits : 0;
  let current = lowest.name;
  for (const tier of ladder) {
    if (credits >= tier.minTierCredits) current = tier.name;
    else break;
  }
  return current;
}
