import { TIER_THRESHOLDS } from "@resort/contracts";
import type { EarnCategory, EntryType, LedgerSource, Tier } from "@resort/contracts";
import type { PropertyReservation, PropertyWithRates } from "@resort/core";

/**
 * Mappers from DB rows to wire DTOs. Timestamps become ISO strings here so the
 * OpenAPI schemas describe exactly what the client receives.
 */

const TIER_ORDER: readonly string[] = ["SILVER", "GOLD", "PLATINUM", "CHAIRMAN"];

export type WalletLike = {
  points: number;
  tier: Tier;
  tierCredits: number;
  version: number;
  updatedAt: Date;
};

export function toWalletDto(wallet: WalletLike) {
  // Tier names are group-configurable now; the static ladder only previews
  // progress for the seeded names. A custom name gets no invented next rung.
  const index = TIER_ORDER.indexOf(wallet.tier);
  const known = index >= 0;
  const currentThreshold = known ? (TIER_THRESHOLDS[wallet.tier] ?? 0) : 0;
  const nextTier =
    known && index < TIER_ORDER.length - 1 ? (TIER_ORDER[index + 1] ?? null) : null;
  const nextThreshold = nextTier === null ? null : (TIER_THRESHOLDS[nextTier] ?? null);

  const span = nextThreshold === null ? 0 : nextThreshold - currentThreshold;
  const progressBps = !known
    ? 0
    : nextThreshold === null || span <= 0
      ? 10_000
      : Math.max(
          0,
          Math.min(10_000, Math.floor(((wallet.tierCredits - currentThreshold) * 10_000) / span)),
        );

  return {
    points: wallet.points,
    tier: wallet.tier,
    tierCredits: wallet.tierCredits,
    version: wallet.version,
    updatedAt: wallet.updatedAt.toISOString(),
    tierProgress: {
      tier: wallet.tier,
      tierCredits: wallet.tierCredits,
      currentThreshold,
      nextTier,
      nextThreshold,
      pointsToNextTier:
        nextThreshold === null ? null : Math.max(0, nextThreshold - wallet.tierCredits),
      progressBps,
    },
  };
}

export type LedgerEntryLike = {
  id: string;
  propertyId: string;
  entryType: EntryType;
  source: LedgerSource;
  points: number;
  tierCredits: number;
  multiplierBps: number;
  moneyCents: number | null;
  refType: string | null;
  refId: string | null;
  idempotencyKey: string;
  createdAt: Date;
};

export function toLedgerEntryDto(entry: LedgerEntryLike) {
  return {
    id: entry.id,
    propertyId: entry.propertyId,
    entryType: entry.entryType,
    source: entry.source,
    points: entry.points,
    tierCredits: entry.tierCredits,
    multiplierBps: entry.multiplierBps,
    moneyCents: entry.moneyCents,
    refType: entry.refType,
    refId: entry.refId,
    idempotencyKey: entry.idempotencyKey,
    createdAt: entry.createdAt.toISOString(),
  };
}

export type EarnRuleLike = {
  id: string;
  category: EarnCategory;
  baseRateBps: number;
  tierBonus: Partial<Record<Tier, number>>;
  validFrom: Date;
  validTo: Date | null;
};

export function toEarnRuleDto(rule: EarnRuleLike) {
  return {
    id: rule.id,
    category: rule.category,
    baseRateBps: rule.baseRateBps,
    tierBonus: rule.tierBonus,
    validFrom: rule.validFrom.toISOString(),
    validTo: rule.validTo?.toISOString() ?? null,
  };
}

export type BoostBandLike = {
  id: string;
  occupancyBelowPct: number;
  multiplierBps: number;
  dailyCapPoints: number | null;
  validFrom: Date;
  validTo: Date | null;
};

export function toBoostBandDto(band: BoostBandLike) {
  return {
    id: band.id,
    occupancyBelowPct: band.occupancyBelowPct,
    multiplierBps: band.multiplierBps,
    dailyCapPoints: band.dailyCapPoints,
    validFrom: band.validFrom.toISOString(),
    validTo: band.validTo?.toISOString() ?? null,
  };
}

export type EarnThresholdLike = {
  id: string;
  category: EarnCategory;
  minAmountCents: number;
  bonusPoints: number;
  validFrom: Date;
  validTo: Date | null;
};

export function toEarnThresholdDto(threshold: EarnThresholdLike) {
  return {
    id: threshold.id,
    category: threshold.category,
    minAmountCents: threshold.minAmountCents,
    bonusPoints: threshold.bonusPoints,
    validFrom: threshold.validFrom.toISOString(),
    validTo: threshold.validTo?.toISOString() ?? null,
  };
}

export type VenueLike = {
  id: string;
  propertyId: string;
  slug: string;
  title: string;
  kind: "SHOW" | "DINING" | "CABANA" | "TABLE";
  startsAt: Date;
  capacity: number;
  remaining: number;
  priceCents: number;
};

export function toVenueDto(venue: VenueLike) {
  return {
    id: venue.id,
    propertyId: venue.propertyId,
    slug: venue.slug,
    title: venue.title,
    kind: venue.kind,
    startsAt: venue.startsAt.toISOString(),
    capacity: venue.capacity,
    remaining: venue.remaining,
    priceCents: venue.priceCents,
  };
}

export type ReservationLike = {
  id: string;
  accountId: string;
  propertyId: string;
  showId: string;
  status: "HELD" | "CONFIRMED" | "CHECKED_IN" | "CANCELLED";
  seats: number;
  amountCents: number;
  earnRuleId: string | null;
  boostBandId: string | null;
  earnMultiplierBps: number;
  pointsQuoted: number | null;
  pointsEarned: number | null;
  qrTokenHash: string | null;
  checkedInAt: Date | null;
  createdAt: Date;
};

export function toReservationDto(reservation: ReservationLike) {
  return {
    id: reservation.id,
    accountId: reservation.accountId,
    propertyId: reservation.propertyId,
    showId: reservation.showId,
    status: reservation.status,
    seats: reservation.seats,
    amountCents: reservation.amountCents,
    earnRuleId: reservation.earnRuleId,
    boostBandId: reservation.boostBandId,
    earnMultiplierBps: reservation.earnMultiplierBps,
    pointsQuoted: reservation.pointsQuoted,
    pointsEarned: reservation.pointsEarned,
    qrTokenHash: reservation.qrTokenHash,
    checkedInAt: reservation.checkedInAt?.toISOString() ?? null,
    createdAt: reservation.createdAt.toISOString(),
  };
}

export type PlayLimitLike = {
  accountId: string;
  dailyCapCents: number | null;
  spentTodayCents: number;
  sessionLimitMinutes: number | null;
  locked: boolean;
  lockedAt: Date | null;
  updatedAt: Date;
};

export function toPlayLimitsDto(limits: PlayLimitLike) {
  return {
    accountId: limits.accountId,
    dailyCapCents: limits.dailyCapCents,
    spentTodayCents: limits.spentTodayCents,
    sessionLimitMinutes: limits.sessionLimitMinutes,
    locked: limits.locked,
    lockedAt: limits.lockedAt?.toISOString() ?? null,
    updatedAt: limits.updatedAt.toISOString(),
  };
}

/** The catalog shape clients see: rates included, internal ids (groupId, createdAt) dropped. */
export function toPropertySummaryDto(property: PropertyWithRates) {
  return {
    id: property.id,
    slug: property.slug,
    name: property.name,
    timezone: property.timezone,
    currency: property.currency,
    status: property.status,
    offerTitle: property.offerTitle,
    occupancyPct: property.occupancyPct,
    baseCoinsPerDollar: property.baseCoinsPerDollar,
    boostMultiplier: property.boostMultiplier,
    effectiveCoinsPerDollar: property.effectiveCoinsPerDollar,
  };
}

export function toPropertyReservationDto(reservation: PropertyReservation) {
  return {
    id: reservation.id,
    propertyId: reservation.propertyId,
    showId: reservation.showId,
    showTitle: reservation.showTitle,
    showKind: reservation.showKind,
    startsAt: reservation.showStartsAt.toISOString(),
    accountId: reservation.accountId,
    guestName: reservation.guestDisplayName,
    guestEmail: reservation.guestEmail,
    seats: reservation.seats,
    amountCents: reservation.amountCents,
    status: reservation.status,
    pointsQuoted: reservation.pointsQuoted,
    pointsEarned: reservation.pointsEarned,
    createdAt: reservation.createdAt.toISOString(),
    checkedInAt: reservation.checkedInAt?.toISOString() ?? null,
  };
}
