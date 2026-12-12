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

const TIER_ORDER: readonly Tier[] = ["SILVER", "GOLD", "PLATINUM", "CHAIRMAN"];

export type TierProgressView = {
  tier: Tier;
  nextTier: Tier | null;
  progressPct: number;
  remainingToNext: number;
  nextThreshold: number | null;
};

export function tierProgress(tierCredits: number): TierProgressView {
  const tier = tierForTierCredits(tierCredits);
  const index = TIER_ORDER.indexOf(tier);
  const nextTier = TIER_ORDER[index + 1] ?? null;
  if (!nextTier) {
    return { tier, nextTier: null, progressPct: 100, remainingToNext: 0, nextThreshold: null };
  }
  const current = TIER_THRESHOLDS[tier];
  const next = TIER_THRESHOLDS[nextTier];
  const earned = Math.max(0, tierCredits - current);
  return {
    tier,
    nextTier,
    progressPct: Math.min(100, Math.round((earned / (next - current)) * 100)),
    remainingToNext: Math.max(0, next - tierCredits),
    nextThreshold: next,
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
