/** One rung of the group's loyalty ladder; mirrors `loyaltyTiers` on the BFF. */
export type TierThreshold = { name: string; minTierCredits: number };

/**
 * The seeded ladder (`DEFAULT_TIER_CONFIGS` on the BFF). It stands in while the
 * group's `loyaltyTiers` query is pending, failed, or empty, so the wallet hero
 * never waits on configuration.
 */
export const DEFAULT_TIER_THRESHOLDS: readonly TierThreshold[] = [
  { name: "SILVER", minTierCredits: 0 },
  { name: "GOLD", minTierCredits: 25_000 },
  { name: "PLATINUM", minTierCredits: 75_000 },
  { name: "CHAIRMAN", minTierCredits: 200_000 },
];

export type TierProgress = {
  tier: string;
  nextTier: string | null;
  currentThreshold: number;
  nextThreshold: number | null;
  progressPct: number;
  remainingToNext: number;
};

/**
 * Ascending, de-duplicated ladder. Tier names are arbitrary once admins can
 * edit them, so junk rows (blank name, negative/NaN credits) are dropped and
 * duplicate thresholds collapse to the first rung. An empty result means the
 * caller gets the seed rather than a hero with no tier.
 */
function normalizeThresholds(tiers?: readonly TierThreshold[]): readonly TierThreshold[] {
  const cleaned = (tiers ?? [])
    .filter(
      (tier) =>
        typeof tier.name === "string" &&
        tier.name.trim().length > 0 &&
        Number.isFinite(tier.minTierCredits) &&
        tier.minTierCredits >= 0,
    )
    .map((tier) => ({ name: tier.name.trim(), minTierCredits: tier.minTierCredits }))
    // Stable sort: a duplicated threshold keeps the first configured name.
    .sort((a, b) => a.minTierCredits - b.minTierCredits);

  const unique: TierThreshold[] = [];
  for (const tier of cleaned) {
    if (unique.some((entry) => entry.minTierCredits === tier.minTierCredits)) continue;
    unique.push(tier);
  }

  return unique.length > 0 ? unique : DEFAULT_TIER_THRESHOLDS;
}

/**
 * Progress inside the member's current band: the highest configured threshold
 * at or below their credits wins, the next rung sets the target. A member below
 * the lowest rung still holds that rung at 0% instead of disappearing.
 */
export function tierProgress(tierCredits: number, tiers?: readonly TierThreshold[]): TierProgress {
  const ladder = normalizeThresholds(tiers);
  const credits = Number.isFinite(tierCredits) ? Math.max(0, tierCredits) : 0;

  let index = 0;
  for (let position = 1; position < ladder.length; position += 1) {
    const rung = ladder[position];
    if (rung != null && rung.minTierCredits <= credits) index = position;
  }

  const current = ladder[index] ?? { name: "SILVER", minTierCredits: 0 };
  const next = ladder[index + 1] ?? null;

  if (next == null) {
    return {
      tier: current.name,
      nextTier: null,
      currentThreshold: current.minTierCredits,
      nextThreshold: null,
      progressPct: 100,
      remainingToNext: 0,
    };
  }

  const span = next.minTierCredits - current.minTierCredits;
  const earnedInBand = credits - current.minTierCredits;
  // A non-positive span can only come from a broken config; never divide by it.
  const progressPct =
    span <= 0
      ? 100
      : Math.min(100, Math.max(0, Math.round((earnedInBand / span) * 100)));

  return {
    tier: current.name,
    nextTier: next.name,
    currentThreshold: current.minTierCredits,
    nextThreshold: next.minTierCredits,
    progressPct,
    remainingToNext: Math.max(0, next.minTierCredits - credits),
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
