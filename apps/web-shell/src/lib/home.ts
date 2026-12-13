import { TIER_THRESHOLDS, tierForTierCredits, type Tier } from "@resort/contracts";

import { graphqlRequest } from "./graphql.js";

export type HomeWallet = { points: number; tier: Tier; tierCredits: number };

export type HomeLimits = {
  dailyCapCents: number | null;
  spentTodayCents: number;
  sessionLimitMinutes: number | null;
  locked: boolean;
};

export type HomeReservation = {
  id: string;
  propertyId: string;
  showId: string;
  status: "HELD" | "CONFIRMED" | "CHECKED_IN" | "CANCELLED";
  seats: number;
  amountCents: number;
  createdAt: string;
  checkedInAt: string | null;
  passToken: string | null;
  passExpiresAt: string | null;
};

export type HomeShow = {
  id: string;
  title: string;
  kind: "SHOW" | "DINING" | "CABANA" | "TABLE";
  startsAt: string;
  remaining: number;
  priceCents: number;
};

export type HomeSummary = {
  wallet: HomeWallet;
  limits: HomeLimits;
  reservations: HomeReservation[];
  shows: HomeShow[];
};

const HOME_QUERY = `query HomeSummary($propertyId: ID!) {
  wallet { points tier tierCredits }
  limits { dailyCapCents spentTodayCents sessionLimitMinutes locked }
  reservations {
    id propertyId showId status seats amountCents createdAt checkedInAt
    passToken passExpiresAt
  }
  shows(propertyId: $propertyId) { id title kind startsAt remaining priceCents }
}`;

export const homeQueryKey = (propertyId: string) => ["shell", "home", propertyId] as const;

export async function fetchHomeSummary(propertyId: string): Promise<HomeSummary> {
  return graphqlRequest<HomeSummary>(HOME_QUERY, { propertyId });
}

/**
 * The seeded ladder in ascending order. Thresholds are read through
 * `TIER_THRESHOLDS` so the contract keeps owning the numbers, but lookups go
 * through this array: a wallet's tier is a free-form string once groups can
 * configure their own ladder, and indexing the record with an unknown key
 * would hand back `undefined` and poison the maths with NaN.
 */
const DEFAULT_LADDER: readonly { name: Tier; threshold: number }[] = [
  { name: "SILVER", threshold: TIER_THRESHOLDS.SILVER ?? 0 },
  { name: "GOLD", threshold: TIER_THRESHOLDS.GOLD ?? 0 },
  { name: "PLATINUM", threshold: TIER_THRESHOLDS.PLATINUM ?? 0 },
  { name: "CHAIRMAN", threshold: TIER_THRESHOLDS.CHAIRMAN ?? 0 },
];

/** Index of a default rung, or -1 for a custom tier name. */
export function defaultLadderIndex(tierName: string): number {
  const normalized = tierName.trim().toUpperCase();
  return DEFAULT_LADDER.findIndex((step) => step.name.toUpperCase() === normalized);
}

export type TierProgressView = {
  tier: Tier;
  nextTier: Tier | null;
  progressPct: number;
  remainingToNext: number;
  nextThreshold: number | null;
};

/**
 * Progress toward the next seeded rung. `walletTier` is the label the wallet
 * actually holds: a group can configure its own ladder, so an unknown name is
 * reported as settled rather than indexed into `TIER_THRESHOLDS`.
 */
export function tierProgress(tierCredits: number, walletTier?: Tier): TierProgressView {
  const credits = Number.isFinite(tierCredits) ? Math.max(0, tierCredits) : 0;
  const tier = walletTier ?? tierForTierCredits(credits);
  const index = defaultLadderIndex(tier);
  const current = index >= 0 ? DEFAULT_LADDER[index] : undefined;
  const next = index >= 0 ? DEFAULT_LADDER[index + 1] : undefined;

  // A custom tier name has no rung on the seeded ladder: report it as settled
  // instead of inventing a next threshold.
  if (!current || !next) {
    return { tier, nextTier: null, progressPct: 100, remainingToNext: 0, nextThreshold: null };
  }

  const span = next.threshold - current.threshold;
  const earned = Math.max(0, credits - current.threshold);
  return {
    tier,
    nextTier: next.name,
    progressPct: span > 0 ? Math.min(100, Math.round((earned / span) * 100)) : 100,
    remainingToNext: Math.max(0, next.threshold - credits),
    nextThreshold: next.threshold,
  };
}

/** The soonest upcoming CONFIRMED/HELD reservation, newest-first input or not. */
export function nextReservation(
  reservations: readonly HomeReservation[],
  shows: readonly HomeShow[],
  now: Date = new Date(),
): { reservation: HomeReservation; show: HomeShow } | null {
  const byShow = new Map(shows.map((show) => [show.id, show]));
  const candidates = reservations
    .filter((reservation) => reservation.status === "CONFIRMED" || reservation.status === "HELD")
    .flatMap((reservation) => {
      const show = byShow.get(reservation.showId);
      return show ? [{ reservation, show }] : [];
    })
    .filter(({ show }) => new Date(show.startsAt).getTime() >= now.getTime() - 6 * 60 * 60 * 1000)
    .sort((a, b) => new Date(a.show.startsAt).getTime() - new Date(b.show.startsAt).getTime());
  return candidates[0] ?? null;
}
