import { createHash, randomUUID } from "node:crypto";

import SchemaBuilder from "@pothos/core";
import type { AuthenticatedAccount, ClaimResult, EarnQuote, SessionClaims } from "@resort/core";
import {
  authenticate,
  cancelReservation,
  changePassword,
  checkInReservation,
  claimIdempotency,
  completeIdempotency,
  createProperty,
  createReservation,
  createTeamMember,
  createTier,
  createVenue,
  deleteProperty,
  deleteTeamMember,
  deleteTier,
  deleteVenue,
  getGroupDashboard,
  getLimits,
  getPlayForecast,
  getPerkVoucher,
  getPropertyEarnings,
  getWallet,
  InvalidStateError,
  listAuditLogs,
  listLedger,
  listPerkVouchers,
  listPropertiesWithRates,
  listPropertyReservations,
  listReservations,
  listTeam,
  listTiersWithCounts,
  markPerkVoucherRedeemed,
  quoteForPurchase,
  readPropertyWithRates,
  redeemPerk as redeemPerkTx,
  registerGuest,
  schema as tables,
  sessionCookie,
  setLimits,
  setPropertyCoinsOffer,
  setTeamMemberActive,
  signSession,
  simulateSpend,
  toPerkVoucherView,
  topUpWallet,
  unlockMember,
  updateProfile,
  updateProperty,
  updateTeamMember,
  updateTier,
  updateVenue,
  writeOutbox,
} from "@resort/core";
import type {
  AuditLogEntry,
  GroupDashboard,
  LoyaltyTierWithCount,
  PerkVoucherView,
  PlayForecast,
  PropertyDashboard,
  PropertyEarnings,
  PropertyReservation,
  PropertyWithRates,
  RevenueByKind,
  TeamMember,
} from "@resort/core";
import { and, asc, desc, eq, gt, ilike, inArray, isNull, or, sql } from "drizzle-orm";

import { ANALYTICS_TTL_SECONDS, CATALOG_TTL_SECONDS, cacheKeys, getWebCache } from "./cache.js";
import type { GraphQLContext } from "./context.js";
import { apiError, isUniqueViolation, mapDomainError } from "./errors.js";
import { issuePassToken, verifyPassToken } from "./pass-token.js";
import { issuePerkToken, parsePerkToken, verifyPerkToken } from "./perk-token.js";

type WalletRow = typeof tables.loyaltyWallets.$inferSelect;
type LedgerEntryRow = typeof tables.loyaltyLedger.$inferSelect;
type ShowRow = typeof tables.shows.$inferSelect;
type PerkRow = typeof tables.perks.$inferSelect;
type ReservationRow = typeof tables.reservations.$inferSelect;
type PlayLimitsRow = typeof tables.playLimits.$inferSelect;

type PlayLimitsView = {
  dailyCapCents: number | null;
  spentTodayCents: number;
  sessionLimitMinutes: number | null;
  locked: boolean;
};

type MemberLockView = {
  accountId: string;
  displayName: string;
  email: string;
  propertyId: string | null;
  propertyName: string;
  locked: boolean;
  lockedAt: Date | null;
  spentTodayCents: number;
  dailyCapCents: number | null;
};

const memberLockSelection = {
  accountId: tables.accounts.id,
  displayName: tables.accounts.displayName,
  email: tables.accounts.email,
  propertyId: tables.accounts.propertyId,
  propertyName: tables.properties.name,
  locked: tables.playLimits.locked,
  lockedAt: tables.playLimits.lockedAt,
  spentTodayCents: tables.playLimits.spentTodayCents,
  dailyCapCents: tables.playLimits.dailyCapCents,
};

function toMemberLock(row: {
  accountId: string;
  displayName: string;
  email: string;
  propertyId: string | null;
  propertyName: string | null;
  locked: boolean;
  lockedAt: Date | null;
  spentTodayCents: number;
  dailyCapCents: number | null;
}): MemberLockView {
  // Guests have no pinned property; the lock is group-wide by design.
  return { ...row, propertyName: row.propertyName ?? "Group-wide" };
}

type EarnQuoteView = EarnQuote & { occupancyPct: number | null };

type BookingResultView = {
  reservation: ReservationRow;
  earn: EarnQuoteView;
};

type CheckInResultView = {
  reservation: ReservationRow;
  credited: number;
  alreadyCheckedIn: boolean;
};

type RedeemResultView = {
  perk: PerkRow;
  wallet: WalletRow;
  pointsSpent: number;
  voucher: PerkVoucherView;
};

type RedeemPerkVoucherResultView = {
  voucher: PerkVoucherView;
  alreadyRedeemed: boolean;
};

const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

const builder = new SchemaBuilder<{
  Context: GraphQLContext;
  Scalars: {
    DateTime: { Input: Date; Output: Date | string };
    Json: { Input: unknown; Output: unknown };
  };
}>({});

const DateTimeScalar = builder.scalarType("DateTime", {
  serialize: (value) =>
    value instanceof Date ? value.toISOString() : new Date(value).toISOString(),
  parseValue: (value) => {
    if (typeof value !== "string") throw new TypeError("DateTime must be an ISO-8601 string");
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) throw new TypeError("Invalid DateTime");
    return date;
  },
});

const AccountRoleEnum = builder.enumType("AccountRole", {
  values: ["GUEST", "STAFF", "PROPERTY_ADMIN", "GROUP_ADMIN"] as const,
});
const AccountStatusEnum = builder.enumType("AccountStatus", {
  values: ["ACTIVE", "SUSPENDED", "DELETED"] as const,
});
const PropertyStatusEnum = builder.enumType("PropertyStatus", {
  values: ["ACTIVE", "PAUSED", "ARCHIVED"] as const,
});
const ReservationStatusEnum = builder.enumType("ReservationStatus", {
  values: ["HELD", "CONFIRMED", "CHECKED_IN", "CANCELLED"] as const,
});
const VenueKindEnum = builder.enumType("VenueKind", {
  values: ["SHOW", "DINING", "CABANA", "TABLE"] as const,
});
const EarnCategoryEnum = builder.enumType("EarnCategory", {
  values: ["ROOM", "DINING", "SHOW", "TABLE", "SPA", "GAMING", "PROMO", "COMP"] as const,
});
const LedgerSourceEnum = builder.enumType("LedgerSource", {
  values: ["GAMING", "ROOM", "DINING", "SHOW", "TABLE", "SPA", "PROMO", "COMP", "REFUND"] as const,
});
const EntryTypeEnum = builder.enumType("EntryType", { values: ["CREDIT", "DEBIT"] as const });
const PerkVoucherStatusEnum = builder.enumType("PerkVoucherStatus", {
  values: ["ISSUED", "REDEEMED"] as const,
});

const AccountType = builder.objectRef<AuthenticatedAccount>("Account").implement({
  fields: (t) => ({
    id: t.exposeID("id"),
    email: t.exposeString("email"),
    displayName: t.exposeString("displayName"),
    role: t.field({ type: AccountRoleEnum, resolve: (account) => account.role }),
    propertyId: t.exposeID("propertyId", { nullable: true }),
  }),
});

type AuthSessionView = { token: string; account: AuthenticatedAccount };

const AuthSessionType = builder.objectRef<AuthSessionView>("AuthSession").implement({
  fields: (t) => ({
    token: t.exposeString("token"),
    account: t.field({ type: AccountType, resolve: (session) => session.account }),
  }),
});

/** Sign a session and attach the browser cookie; returns the token for natives. */
function startSession(context: GraphQLContext, account: AuthenticatedAccount): string {
  const claims: SessionClaims = {
    accountId: account.id,
    role: account.role,
    propertyId: account.propertyId,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const token = signSession(claims, context.config.SESSION_SECRET);
  context.cookies.push(sessionCookie(token, SESSION_TTL_SECONDS));
  return token;
}

const TeamMemberType = builder.objectRef<TeamMember>("TeamMember").implement({
  fields: (t) => ({
    id: t.exposeID("id"),
    email: t.exposeString("email"),
    displayName: t.exposeString("displayName"),
    role: t.field({ type: AccountRoleEnum, resolve: (member) => member.role }),
    propertyId: t.exposeID("propertyId", { nullable: true }),
    status: t.field({ type: AccountStatusEnum, resolve: (member) => member.status }),
    createdAt: t.field({ type: DateTimeScalar, resolve: (member) => member.createdAt }),
  }),
});

const WalletType = builder.objectRef<WalletRow>("Wallet").implement({
  fields: (t) => ({
    points: t.exposeInt("points"),
    cashBalanceCents: t.exposeInt("cashBalanceCents"),
    tier: t.exposeString("tier"),
    tierCredits: t.exposeInt("tierCredits"),
    version: t.exposeInt("version"),
  }),
});

const LoyaltyTierType = builder.objectRef<LoyaltyTierWithCount>("LoyaltyTier").implement({
  fields: (t) => ({
    id: t.exposeID("id"),
    name: t.exposeString("name"),
    minTierCredits: t.exposeInt("minTierCredits"),
    memberCount: t.exposeInt("memberCount"),
  }),
});

const MemberLockType = builder.objectRef<MemberLockView>("MemberLock").implement({
  fields: (t) => ({
    accountId: t.exposeID("accountId"),
    displayName: t.exposeString("displayName"),
    email: t.exposeString("email"),
    propertyId: t.exposeID("propertyId", { nullable: true }),
    propertyName: t.exposeString("propertyName"),
    locked: t.exposeBoolean("locked"),
    lockedAt: t.field({
      type: DateTimeScalar,
      nullable: true,
      resolve: (row) => row.lockedAt,
    }),
    spentTodayCents: t.exposeInt("spentTodayCents"),
    dailyCapCents: t.exposeInt("dailyCapCents", { nullable: true }),
  }),
});

const TopUpResultType = builder.objectRef<{ cashBalanceCents: number; amountCents: number }>(
  "TopUpResult",
).implement({
  fields: (t) => ({
    cashBalanceCents: t.exposeInt("cashBalanceCents"),
    amountCents: t.exposeInt("amountCents"),
  }),
});

const LedgerEntryType = builder.objectRef<LedgerEntryRow>("LedgerEntry").implement({
  fields: (t) => ({
    id: t.exposeID("id"),
    points: t.exposeInt("points"),
    source: t.field({ type: LedgerSourceEnum, resolve: (entry) => entry.source }),
    entryType: t.field({ type: EntryTypeEnum, resolve: (entry) => entry.entryType }),
    multiplierBps: t.exposeInt("multiplierBps"),
    moneyCents: t.exposeInt("moneyCents", { nullable: true }),
    createdAt: t.field({ type: DateTimeScalar, resolve: (entry) => entry.createdAt }),
  }),
});

const PropertyType = builder.objectRef<PropertyWithRates>("Property").implement({
  fields: (t) => ({
    id: t.exposeID("id"),
    slug: t.exposeString("slug"),
    name: t.exposeString("name"),
    timezone: t.exposeString("timezone"),
    currency: t.exposeString("currency"),
    status: t.field({ type: PropertyStatusEnum, resolve: (property) => property.status }),
    offerTitle: t.exposeString("offerTitle", { nullable: true }),
    occupancyPct: t.exposeFloat("occupancyPct", { nullable: true }),
    baseCoinsPerDollar: t.exposeFloat("baseCoinsPerDollar"),
    boostMultiplier: t.exposeFloat("boostMultiplier"),
    effectiveCoinsPerDollar: t.exposeFloat("effectiveCoinsPerDollar"),
  }),
});

const ShowType = builder.objectRef<ShowRow>("Show").implement({
  fields: (t) => ({
    id: t.exposeID("id"),
    propertyId: t.exposeID("propertyId"),
    title: t.exposeString("title"),
    kind: t.field({ type: VenueKindEnum, resolve: (show) => show.kind }),
    startsAt: t.field({ type: DateTimeScalar, resolve: (show) => show.startsAt }),
    capacity: t.exposeInt("capacity"),
    remaining: t.exposeInt("remaining"),
    priceCents: t.exposeInt("priceCents"),
  }),
});

const PerkType = builder.objectRef<PerkRow>("Perk").implement({
  fields: (t) => ({
    id: t.exposeID("id"),
    propertyId: t.exposeID("propertyId", { nullable: true }),
    name: t.exposeString("name"),
    description: t.exposeString("description"),
    category: t.field({ type: EarnCategoryEnum, resolve: (perk) => perk.category }),
    pointCost: t.exposeInt("pointCost"),
    active: t.exposeBoolean("active"),
  }),
});

const PerkVoucherType = builder.objectRef<PerkVoucherView>("PerkVoucher").implement({
  fields: (t) => ({
    id: t.exposeID("id"),
    perkId: t.exposeID("perkId"),
    perkName: t.exposeString("perkName"),
    description: t.exposeString("description"),
    category: t.field({ type: EarnCategoryEnum, resolve: (voucher) => voucher.category }),
    pointCost: t.exposeInt("pointCost"),
    propertyId: t.exposeID("propertyId", { nullable: true }),
    propertyName: t.exposeString("propertyName", { nullable: true }),
    memberName: t.exposeString("memberName"),
    token: t.field({
      type: "String",
      description:
        "Signed `hp1:` QR payload, derived from the stored expiry so it is never persisted.",
      resolve: (voucher) =>
        issuePerkToken(
          {
            redemptionId: voucher.id,
            accountId: voucher.accountId,
            perkId: voucher.perkId,
          },
          voucher.expiresAt,
        ),
    }),
    expiresAt: t.field({ type: DateTimeScalar, resolve: (voucher) => voucher.expiresAt }),
    status: t.field({
      type: PerkVoucherStatusEnum,
      resolve: (voucher) => voucher.status,
    }),
    redeemedAt: t.field({
      type: DateTimeScalar,
      nullable: true,
      resolve: (voucher) => voucher.redeemedAt,
    }),
  }),
});

const EarnQuoteType = builder.objectRef<EarnQuoteView>("EarnQuote").implement({
  fields: (t) => ({
    basePoints: t.exposeInt("basePoints"),
    tierBonusPoints: t.exposeInt("tierBonusPoints"),
    boostPoints: t.exposeInt("boostPoints"),
    thresholdBonus: t.exposeInt("thresholdBonus"),
    totalPoints: t.exposeInt("totalPoints"),
    multiplierBps: t.exposeInt("multiplierBps"),
    boostLabel: t.exposeString("boostLabel", { nullable: true }),
    boostExhausted: t.exposeBoolean("boostExhausted"),
    occupancyPct: t.exposeFloat("occupancyPct", { nullable: true }),
  }),
});

const ReservationType = builder.objectRef<ReservationRow>("Reservation").implement({
  fields: (t) => ({
    id: t.exposeID("id"),
    propertyId: t.exposeID("propertyId"),
    showId: t.exposeID("showId"),
    status: t.field({ type: ReservationStatusEnum, resolve: (reservation) => reservation.status }),
    seats: t.exposeInt("seats"),
    amountCents: t.exposeInt("amountCents"),
    pointsQuoted: t.exposeInt("pointsQuoted", { nullable: true }),
    pointsEarned: t.exposeInt("pointsEarned", { nullable: true }),
    earnMultiplierBps: t.exposeInt("earnMultiplierBps"),
    createdAt: t.field({ type: DateTimeScalar, resolve: (reservation) => reservation.createdAt }),
    checkedInAt: t.field({
      type: DateTimeScalar,
      nullable: true,
      resolve: (reservation) => reservation.checkedInAt,
    }),
    passToken: t.field({
      type: "String",
      nullable: true,
      description:
        "Signed one-time pass payload for the QR code. Null once the reservation is checked in or cancelled.",
      resolve: (reservation) =>
        reservation.status === "HELD" || reservation.status === "CONFIRMED"
          ? issuePassToken({
              reservationId: reservation.id,
              accountId: reservation.accountId,
              propertyId: reservation.propertyId,
            }).token
          : null,
    }),
    passExpiresAt: t.field({
      type: DateTimeScalar,
      nullable: true,
      resolve: (reservation) =>
        reservation.status === "HELD" || reservation.status === "CONFIRMED"
          ? issuePassToken({
              reservationId: reservation.id,
              accountId: reservation.accountId,
              propertyId: reservation.propertyId,
            }).expiresAt
          : null,
    }),
    expiredPassToken: t.field({
      type: "String",
      nullable: true,
      description:
        "A genuinely expired pass for the same reservation, so the UI can preview the `pass_expired` rejection. Staff check-in rejects it server-side.",
      resolve: (reservation) =>
        reservation.status === "HELD" || reservation.status === "CONFIRMED"
          ? issuePassToken(
              {
                reservationId: reservation.id,
                accountId: reservation.accountId,
                propertyId: reservation.propertyId,
              },
              new Date(Date.now() - 25 * 60 * 60 * 1000),
            ).token
          : null,
    }),
  }),
});

const PlayLimitsType = builder.objectRef<PlayLimitsView>("PlayLimits").implement({
  fields: (t) => ({
    dailyCapCents: t.exposeInt("dailyCapCents", { nullable: true }),
    spentTodayCents: t.exposeInt("spentTodayCents"),
    sessionLimitMinutes: t.exposeInt("sessionLimitMinutes", { nullable: true }),
    locked: t.exposeBoolean("locked"),
  }),
});

const PlayForecastType = builder.objectRef<PlayForecast>("PlayForecast").implement({
  fields: (t) => ({
    spendRateCentsPerHour: t.exposeInt("spendRateCentsPerHour", { nullable: false }),
    rateWindowMinutes: t.exposeInt("rateWindowMinutes", { nullable: false }),
    spentTodayCents: t.exposeInt("spentTodayCents", { nullable: false }),
    dailyCapCents: t.exposeInt("dailyCapCents", { nullable: true }),
    remainingCents: t.exposeInt("remainingCents", { nullable: true }),
    minutesToCap: t.exposeInt("minutesToCap", { nullable: true }),
    projectedCapAt: t.field({
      type: DateTimeScalar,
      nullable: true,
      resolve: (forecast) => forecast.projectedCapAt,
    }),
    additionalPointsAtCap: t.exposeInt("additionalPointsAtCap", { nullable: true }),
    projectedPoints: t.exposeInt("projectedPoints", { nullable: true }),
    projectedTier: t.exposeString("projectedTier", { nullable: true }),
    currentTier: t.exposeString("currentTier", { nullable: false }),
    nextTier: t.exposeString("nextTier", { nullable: true }),
    pointsToNextTier: t.exposeInt("pointsToNextTier", { nullable: false }),
    averageVisitPoints: t.exposeInt("averageVisitPoints", { nullable: false }),
    estimatedVisitsToNextTier: t.exposeInt("estimatedVisitsToNextTier", { nullable: true }),
  }),
});

const BookingResultType = builder.objectRef<BookingResultView>("BookingResult").implement({
  fields: (t) => ({
    reservation: t.field({ type: ReservationType, resolve: (result) => result.reservation }),
    earn: t.field({ type: EarnQuoteType, resolve: (result) => result.earn }),
  }),
});

const CheckInResultType = builder.objectRef<CheckInResultView>("CheckInResult").implement({
  fields: (t) => ({
    reservation: t.field({ type: ReservationType, resolve: (result) => result.reservation }),
    credited: t.exposeInt("credited"),
    alreadyCheckedIn: t.exposeBoolean("alreadyCheckedIn"),
  }),
});

const RedeemResultType = builder.objectRef<RedeemResultView>("RedeemResult").implement({
  fields: (t) => ({
    perk: t.field({ type: PerkType, resolve: (result) => result.perk }),
    wallet: t.field({ type: WalletType, resolve: (result) => result.wallet }),
    pointsSpent: t.exposeInt("pointsSpent"),
    voucher: t.field({ type: PerkVoucherType, resolve: (result) => result.voucher }),
  }),
});

const RedeemPerkVoucherResultType = builder
  .objectRef<RedeemPerkVoucherResultView>("RedeemPerkVoucherResult")
  .implement({
    fields: (t) => ({
      voucher: t.field({ type: PerkVoucherType, resolve: (result) => result.voucher }),
      alreadyRedeemed: t.exposeBoolean("alreadyRedeemed"),
    }),
  });

const JsonScalar = builder.scalarType("Json", {
  serialize: (value: unknown) => value,
});

const RevenueByKindType = builder.objectRef<RevenueByKind>("RevenueByKind").implement({
  fields: (t) => ({
    kind: t.field({ type: VenueKindEnum, resolve: (entry) => entry.kind }),
    revenueCents: t.exposeInt("revenueCents"),
    bookings: t.exposeInt("bookings"),
  }),
});

const PropertyEarningsType = builder.objectRef<PropertyEarnings>("PropertyEarnings").implement({
  fields: (t) => ({
    property: t.field({
      type: PropertyType,
      nullable: true,
      resolve: (earnings, _args, context) => context.propertyLoader.load(earnings.propertyId),
    }),
    grossRevenueCents: t.exposeInt("grossRevenueCents"),
    checkedInRevenueCents: t.exposeInt("checkedInRevenueCents"),
    totalBookings: t.exposeInt("totalBookings"),
    checkedInCount: t.exposeInt("checkedInCount"),
    pointsIssued: t.exposeInt("pointsIssued"),
    pointsRedeemed: t.exposeInt("pointsRedeemed"),
    activeStaffCount: t.exposeInt("activeStaffCount"),
    upcomingEventsCount: t.exposeInt("upcomingEventsCount"),
    revenueByKind: t.field({
      type: [RevenueByKindType],
      resolve: (earnings) => earnings.revenueByKind,
    }),
  }),
});

type PropertyDashboardView = PropertyDashboard & {
  checkedInRevenueCents: number;
  checkedInCount: number;
  upcomingEventsCount: number;
  revenueSharePct: number;
};

const PropertyDashboardType = builder.objectRef<PropertyDashboardView>(
  "PropertyDashboard",
).implement({
  fields: (t) => ({
    property: t.field({
      type: PropertyType,
      nullable: true,
      resolve: (row, _args, context) => context.propertyLoader.load(row.propertyId),
    }),
    revenueCents: t.exposeInt("revenueCents"),
    checkedInRevenueCents: t.exposeInt("checkedInRevenueCents"),
    bookings: t.exposeInt("totalBookings"),
    checkedInCount: t.exposeInt("checkedInCount"),
    pointsIssued: t.exposeInt("pointsIssued"),
    activeStaffCount: t.exposeInt("activeStaffCount"),
    upcomingEventsCount: t.exposeInt("upcomingEventsCount"),
    revenueSharePct: t.exposeFloat("revenueSharePct"),
    isLowRevenue: t.exposeBoolean("isLowRevenue"),
  }),
});

type GroupDashboardView = GroupDashboard & {
  totalActiveProperties: number;
  properties: PropertyDashboardView[];
};

const GroupDashboardType = builder.objectRef<GroupDashboardView>("GroupDashboard").implement({
  fields: (t) => ({
    totalRevenueCents: t.exposeInt("totalRevenueCents"),
    totalBookings: t.exposeInt("totalBookings"),
    totalPointsIssued: t.exposeInt("totalPointsIssued"),
    totalActiveProperties: t.exposeInt("totalActiveProperties"),
    averageRevenueCents: t.exposeFloat("averageRevenueCents"),
    properties: t.field({ type: [PropertyDashboardType], resolve: (dashboard) => dashboard.properties }),
  }),
});

const AuditLogEntryType = builder.objectRef<AuditLogEntry>("AuditLogEntry").implement({
  fields: (t) => ({
    id: t.exposeID("id"),
    eventType: t.exposeString("eventType"),
    aggregateType: t.exposeString("aggregateType"),
    aggregateId: t.exposeID("aggregateId", { nullable: true }),
    propertyId: t.exposeID("propertyId", { nullable: true }),
    actorId: t.exposeID("actorId", { nullable: true }),
    summary: t.exposeString("summary"),
    payload: t.field({ type: JsonScalar, resolve: (entry) => entry.payload }),
    createdAt: t.field({ type: DateTimeScalar, resolve: (entry) => entry.createdAt }),
  }),
});

const PropertyReservationType = builder.objectRef<PropertyReservation>(
  "PropertyReservation",
).implement({
  fields: (t) => ({
    id: t.exposeID("id"),
    propertyId: t.exposeID("propertyId"),
    showId: t.exposeID("showId"),
    showTitle: t.exposeString("showTitle"),
    showKind: t.field({ type: VenueKindEnum, resolve: (row) => row.showKind }),
    startsAt: t.field({ type: DateTimeScalar, resolve: (row) => row.showStartsAt }),
    accountId: t.exposeID("accountId"),
    guestName: t.field({ type: "String", resolve: (row) => row.guestDisplayName }),
    guestEmail: t.field({ type: "String", resolve: (row) => row.guestEmail }),
    seats: t.exposeInt("seats"),
    amountCents: t.exposeInt("amountCents"),
    status: t.field({ type: ReservationStatusEnum, resolve: (row) => row.status }),
    pointsQuoted: t.exposeInt("pointsQuoted", { nullable: true }),
    pointsEarned: t.exposeInt("pointsEarned", { nullable: true }),
    createdAt: t.field({ type: DateTimeScalar, resolve: (row) => row.createdAt }),
    checkedInAt: t.field({
      type: DateTimeScalar,
      nullable: true,
      resolve: (row) => row.checkedInAt,
    }),
  }),
});

async function run<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    mapDomainError(error);
  }
}

function requireAccount(context: GraphQLContext): AuthenticatedAccount {
  if (!context.account) throw apiError("unauthorized", "Sign in to access this resource");
  return context.account;
}

function requireStaff(context: GraphQLContext): AuthenticatedAccount {
  const account = requireAccount(context);
  if (
    account.role !== "STAFF" &&
    account.role !== "PROPERTY_ADMIN" &&
    account.role !== "GROUP_ADMIN"
  ) {
    throw apiError("forbidden", "Staff or admin role required");
  }
  return account;
}

function requireAdmin(context: GraphQLContext): AuthenticatedAccount {
  const account = requireAccount(context);
  if (account.role !== "GROUP_ADMIN" && account.role !== "PROPERTY_ADMIN") {
    throw apiError("forbidden", "Admin role required");
  }
  return account;
}

/** A property id is only usable if it belongs to the actor's group. */
async function assertPropertyInGroup(
  context: GraphQLContext,
  propertyId: string,
  groupId: string,
): Promise<void> {
  const [property] = await context.db
    .select({ groupId: tables.properties.groupId })
    .from(tables.properties)
    .where(eq(tables.properties.id, propertyId));
  if (!property || property.groupId !== groupId) throw apiError("not_found", "Property not found");
}

function assertPropertyScope(account: AuthenticatedAccount, propertyId: string): void {
  if (account.role === "GROUP_ADMIN") return;
  if (account.propertyId === propertyId) return;
  throw apiError("forbidden", "This resource belongs to another property");
}

function canActOnProperty(account: AuthenticatedAccount, propertyId: string): boolean {
  return account.role === "GROUP_ADMIN" || account.propertyId === propertyId;
}

function requireGroupAdmin(context: GraphQLContext): AuthenticatedAccount {
  const account = requireAccount(context);
  if (account.role !== "GROUP_ADMIN") {
    throw apiError("forbidden", "Group admin role required");
  }
  return account;
}

/**
 * The group rollup from core plus the per-property columns the dashboard grid
 * needs that are not in the core projection: checked-in totals, upcoming event
 * count and the revenue share (computed here, not cached anywhere).
 */
async function buildGroupDashboard(
  context: GraphQLContext,
  groupId: string,
): Promise<GroupDashboardView> {
  const dashboard = await getGroupDashboard(context.db, { groupId });
  const ids = dashboard.properties.map((property) => property.propertyId);

  const [checkedInRows, upcomingRows] = await Promise.all([
    ids.length === 0
      ? Promise.resolve([] as Array<{ propertyId: string; total: number; count: number }>)
      : context.db
          .select({
            propertyId: tables.reservations.propertyId,
            total: sql<number>`coalesce(sum(${tables.reservations.amountCents}), 0)::int`,
            count: sql<number>`count(*)::int`,
          })
          .from(tables.reservations)
          .where(
            and(
              inArray(tables.reservations.propertyId, ids),
              eq(tables.reservations.status, "CHECKED_IN"),
            ),
          )
          .groupBy(tables.reservations.propertyId),
    ids.length === 0
      ? Promise.resolve([] as Array<{ propertyId: string; count: number }>)
      : context.db
          .select({
            propertyId: tables.shows.propertyId,
            count: sql<number>`count(*)::int`,
          })
          .from(tables.shows)
          .where(
            and(
              inArray(tables.shows.propertyId, ids),
              gt(tables.shows.startsAt, new Date()),
            ),
          )
          .groupBy(tables.shows.propertyId),
  ]);

  const checkedInByProperty = new Map(checkedInRows.map((row) => [row.propertyId, row]));
  const upcomingByProperty = new Map(upcomingRows.map((row) => [row.propertyId, row]));

  const properties: PropertyDashboardView[] = dashboard.properties.map((property) => {
    const checkedIn = checkedInByProperty.get(property.propertyId);
    const upcoming = upcomingByProperty.get(property.propertyId);
    return {
      ...property,
      checkedInRevenueCents: checkedIn?.total ?? 0,
      checkedInCount: checkedIn?.count ?? 0,
      upcomingEventsCount: upcoming?.count ?? 0,
      revenueSharePct:
        dashboard.totalRevenueCents > 0
          ? Number(((property.revenueCents / dashboard.totalRevenueCents) * 100).toFixed(2))
          : 0,
    };
  });

  return {
    ...dashboard,
    totalActiveProperties: dashboard.properties.filter((property) => property.status === "ACTIVE")
      .length,
    properties,
  };
}

function isBookingResult(value: unknown): value is BookingResultView {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.reservation === "object" &&
    record.reservation !== null &&
    typeof record.earn === "object" &&
    record.earn !== null
  );
}

function defaultLimits(): PlayLimitsView {
  return { dailyCapCents: null, spentTodayCents: 0, sessionLimitMinutes: null, locked: false };
}

/**
 * Drizzle wraps unique violations, and core's claim helper only inspects the
 * top-level code. Reading the claimed row first keeps sequential retries cheap
 * and lets the catch below recover from a concurrent claim.
 */
async function storedBookingReplay(
  context: GraphQLContext,
  key: string,
  requestHash: string,
): Promise<BookingResultView | null> {
  const [existing] = await context.db
    .select()
    .from(tables.idempotencyKeys)
    .where(eq(tables.idempotencyKeys.key, key));
  if (!existing) return null;
  if (existing.requestHash !== requestHash) {
    throw apiError(
      "invalid_state",
      "This Idempotency-Key was reused with a different request body",
    );
  }
  if (isBookingResult(existing.response)) return existing.response;
  throw apiError(
    "invalid_state",
    "This Idempotency-Key is already in flight or has no stored response",
  );
}

/** Claims a key; a concurrent claim is resolved by reading the winning row. */
async function claimBookingKey(
  context: GraphQLContext,
  key: string,
  accountId: string,
  requestHash: string,
): Promise<ClaimResult> {
  try {
    return await claimIdempotency(context.db, {
      key,
      accountId,
      endpoint: "bookShow",
      requestHash,
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { replay: await storedBookingReplay(context, key, requestHash) };
    }
    if (
      error instanceof Error &&
      error.message === "Idempotency key reused with a different request body"
    ) {
      throw apiError(
        "invalid_state",
        "This Idempotency-Key was reused with a different request body",
      );
    }
    throw error;
  }
}

function toPlayLimits(limits: PlayLimitsRow | PlayLimitsView | null): PlayLimitsView {
  if (!limits) return defaultLimits();
  return {
    dailyCapCents: limits.dailyCapCents,
    spentTodayCents: limits.spentTodayCents,
    sessionLimitMinutes: limits.sessionLimitMinutes,
    locked: limits.locked,
  };
}

builder.queryType({
  fields: (t) => ({
    me: t.field({
      type: AccountType,
      nullable: true,
      description: "The signed-in account, or null when the session cookie is missing/expired.",
      resolve: (_parent, _args, context) => context.account,
    }),

    team: t.field({
      type: [TeamMemberType],
      description:
        "Staff roster. GROUP_ADMIN: every property in the group (optionally scoped); PROPERTY_ADMIN: own property only.",
      args: { propertyId: t.arg.id({ required: false }) },
      resolve: (_parent, args, context) =>
        run(async () => {
          const account = requireAdmin(context);
          let scopePropertyId = args.propertyId ?? null;

          if (account.role === "PROPERTY_ADMIN") {
            if (!account.propertyId) throw apiError("forbidden", "Admin has no property scope");
            if (scopePropertyId != null && scopePropertyId !== account.propertyId) {
              throw apiError("forbidden", "Property admins may only view their own property");
            }
            scopePropertyId = account.propertyId;
          } else if (scopePropertyId != null) {
            await assertPropertyInGroup(context, scopePropertyId, account.groupId);
          }

          return listTeam(context.db, { groupId: account.groupId, scopePropertyId });
        }),
    }),

    wallet: t.field({
      type: WalletType,
      resolve: (_parent, _args, context) =>
        run(async () => {
          const account = requireAccount(context);
          const wallet = await getWallet(context.db, account.id);
          if (!wallet) throw apiError("not_found", "Wallet not found");
          return wallet;
        }),
    }),

    ledger: t.field({
      type: [LedgerEntryType],
      args: { limit: t.arg.int({ required: false, defaultValue: 20 }) },
      resolve: (_parent, args, context) =>
        run(async () => {
          const account = requireAccount(context);
          const limit = Math.min(Math.max(args.limit ?? 20, 1), 100);
          return listLedger(context.db, account.id, limit);
        }),
    }),

    loyaltyTiers: t.field({
      type: [LoyaltyTierType],
      description:
        "The signed-in member's group loyalty ladder (ascending) with the live member count per rung.",
      resolve: (_parent, _args, context) =>
        run(async () => {
          const account = requireAccount(context);
          return listTiersWithCounts(context.db, account.groupId);
        }),
    }),

    memberLocks: t.field({
      type: [MemberLockType],
      description:
        "Locked guest members in the group (staff/admin). `search` matches email or display name, case-insensitively.",
      args: { search: t.arg.string({ required: false }) },
      resolve: (_parent, args, context) =>
        run(async () => {
          const account = requireStaff(context);
          const search = args.search?.trim() ?? "";
          const pattern =
            search.length > 0 ? `%${search.replace(/[\\%_]/g, "\\$&")}%` : null;

          const rows = await context.db
            .select(memberLockSelection)
            .from(tables.playLimits)
            .innerJoin(tables.accounts, eq(tables.accounts.id, tables.playLimits.accountId))
            .leftJoin(tables.properties, eq(tables.properties.id, tables.accounts.propertyId))
            .where(
              and(
                eq(tables.accounts.groupId, account.groupId),
                eq(tables.accounts.role, "GUEST"),
                eq(tables.playLimits.locked, true),
                pattern === null
                  ? undefined
                  : or(
                      ilike(tables.accounts.email, pattern),
                      ilike(tables.accounts.displayName, pattern),
                    ),
              ),
            )
            .orderBy(desc(tables.playLimits.lockedAt));

          return rows.map(toMemberLock);
        }),
    }),

    properties: t.field({
      type: [PropertyType],
      args: { includeArchived: t.arg.boolean({ required: false }) },
      resolve: (_parent, args, context) =>
        run(async () => {
          // Only a GROUP_ADMIN may lift the archive filter. Everyone else —
          // guests, staff, property admins — sees live properties even if
          // they pass `includeArchived: true`.
          const includeArchived =
            context.account?.role === "GROUP_ADMIN" && (args.includeArchived ?? false);
          const groupId = context.account?.groupId ?? "public";
          return getWebCache(context.config).withCache(
            cacheKeys.properties(groupId, includeArchived),
            CATALOG_TTL_SECONDS,
            () => listPropertiesWithRates(context.db, { includeArchived }),
          );
        }),
    }),

    propertyEarnings: t.field({
      type: PropertyEarningsType,
      description:
        "Live earnings for one property. PROPERTY_ADMIN is pinned to its own property; GROUP_ADMIN may read any property in the group, defaulting to the group's first property when the argument is omitted.",
      args: { propertyId: t.arg.id({ required: false }) },
      resolve: (_parent, args, context) =>
        run(async () => {
          const account = requireAdmin(context);
          let propertyId: string;
          if (account.role === "PROPERTY_ADMIN") {
            if (!account.propertyId) throw apiError("forbidden", "Admin has no property scope");
            if (args.propertyId != null && args.propertyId !== account.propertyId) {
              throw apiError("forbidden", "Property admins may only view their own property");
            }
            propertyId = account.propertyId;
          } else if (args.propertyId != null) {
            propertyId = args.propertyId;
          } else {
            const [first] = await context.db
              .select({ id: tables.properties.id })
              .from(tables.properties)
              .where(eq(tables.properties.groupId, account.groupId))
              .orderBy(asc(tables.properties.slug))
              .limit(1);
            if (!first) throw apiError("not_found", "Group has no properties");
            propertyId = first.id;
          }
          await assertPropertyInGroup(context, propertyId, account.groupId);
          return getWebCache(context.config).withCache(
            cacheKeys.propertyEarnings(propertyId),
            ANALYTICS_TTL_SECONDS,
            () =>
              getPropertyEarnings(context.db, {
                groupId: account.groupId,
                propertyId,
              }),
          );
        }),
    }),

    groupDashboard: t.field({
      type: GroupDashboardType,
      description: "Group-wide rollup with a per-property low-revenue signal. GROUP_ADMIN only.",
      resolve: (_parent, _args, context) =>
        run(async () => {
          const account = requireGroupAdmin(context);
          return getWebCache(context.config).withCache(
            cacheKeys.groupDashboard(account.groupId),
            ANALYTICS_TTL_SECONDS,
            () => buildGroupDashboard(context, account.groupId),
          );
        }),
    }),

    auditLogs: t.field({
      type: [AuditLogEntryType],
      description:
        "Merged audit trail (outbox + Mongo event log). PROPERTY_ADMIN is pinned to its own property; GROUP_ADMIN may scope to one property or read the whole group.",
      args: {
        propertyId: t.arg.id({ required: false }),
        limit: t.arg.int({ required: false, defaultValue: 50 }),
      },
      resolve: (_parent, args, context) =>
        run(async () => {
          const account = requireAdmin(context);
          let propertyId = args.propertyId ?? null;

          if (account.role === "PROPERTY_ADMIN") {
            if (!account.propertyId) throw apiError("forbidden", "Admin has no property scope");
            if (propertyId != null && propertyId !== account.propertyId) {
              throw apiError("forbidden", "Property admins may only view their own property");
            }
            propertyId = account.propertyId;
          } else if (propertyId != null) {
            await assertPropertyInGroup(context, propertyId, account.groupId);
          }

          const limit = Math.min(Math.max(args.limit ?? 50, 1), 200);
          return listAuditLogs(context.db, { groupId: account.groupId, propertyId, limit });
        }),
    }),

    propertyReservations: t.field({
      type: [PropertyReservationType],
      description:
        "Reservations for one property (optionally one show) with guest and venue detail. STAFF and PROPERTY_ADMIN are pinned to their own property; GROUP_ADMIN defaults to the group's first property.",
      args: {
        propertyId: t.arg.id({ required: false }),
        showId: t.arg.id({ required: false }),
      },
      resolve: (_parent, args, context) =>
        run(async () => {
          const account = requireStaff(context);
          let propertyId = args.propertyId ?? null;

          if (account.role === "GROUP_ADMIN") {
            if (propertyId == null) {
              const [first] = await context.db
                .select({ id: tables.properties.id })
                .from(tables.properties)
                .where(eq(tables.properties.groupId, account.groupId))
                .orderBy(asc(tables.properties.slug))
                .limit(1);
              if (!first) throw apiError("not_found", "No property available in this group");
              propertyId = first.id;
            } else {
              await assertPropertyInGroup(context, propertyId, account.groupId);
            }
          } else {
            if (!account.propertyId) throw apiError("forbidden", "Staff has no property scope");
            if (propertyId != null && propertyId !== account.propertyId) {
              throw apiError("forbidden", "Staff may only view their own property");
            }
            propertyId = account.propertyId;
          }

          return listPropertyReservations(context.db, {
            propertyId,
            ...(args.showId == null ? {} : { showId: args.showId }),
          });
        }),
    }),

    shows: t.field({
      type: [ShowType],
      args: { propertyId: t.arg.id({ required: true }) },
      resolve: (_parent, args, context) =>
        run(async () => {
          const property = await context.propertyLoader.load(args.propertyId);
          if (!property) throw apiError("not_found", "Property not found");
          // `remaining` is part of the row; reservation.* events evict it.
          return getWebCache(context.config).withCache(
            cacheKeys.shows(args.propertyId),
            CATALOG_TTL_SECONDS,
            () =>
              context.db
                .select()
                .from(tables.shows)
                .where(eq(tables.shows.propertyId, args.propertyId))
                .orderBy(asc(tables.shows.startsAt)),
          );
        }),
    }),

    perks: t.field({
      type: [PerkType],
      args: { propertyId: t.arg.id({ required: false }) },
      resolve: (_parent, args, context) =>
        run(async () => {
          const propertyId = args.propertyId ?? null;
          if (propertyId) {
            const property = await context.propertyLoader.load(propertyId);
            if (!property) throw apiError("not_found", "Property not found");
          }
          return getWebCache(context.config).withCache(
            cacheKeys.perks(propertyId),
            CATALOG_TTL_SECONDS,
            () =>
              context.db
                .select()
                .from(tables.perks)
                .where(
                  propertyId
                    ? and(
                        eq(tables.perks.active, true),
                        or(isNull(tables.perks.propertyId), eq(tables.perks.propertyId, propertyId)),
                      )
                    : eq(tables.perks.active, true),
                )
                .orderBy(asc(tables.perks.name)),
          );
        }),
    }),

    perkVouchers: t.field({
      type: [PerkVoucherType],
      description:
        "The signed-in member's perk vouchers, newest first. Tokens are signed from each stored expiry, never stored.",
      resolve: (_parent, _args, context) =>
        run(async () => {
          const account = requireAccount(context);
          return listPerkVouchers(context.db, account.id);
        }),
    }),

    earnPreview: t.field({
      type: EarnQuoteType,
      description:
        "The same pure quote used at commit. Anonymous callers preview at SILVER; signed-in callers use their real tier.",
      args: {
        propertyId: t.arg.id({ required: true }),
        category: t.arg({ type: EarnCategoryEnum, required: true }),
        amountCents: t.arg.int({ required: true }),
      },
      resolve: (_parent, args, context) =>
        run(async () => {
          const property = await context.propertyLoader.load(args.propertyId);
          if (!property) throw apiError("not_found", "Property not found");
          const wallet = context.account ? await getWallet(context.db, context.account.id) : null;
          const tier = wallet?.tier ?? "SILVER";
          return getWebCache(context.config).withCache(
            cacheKeys.earnPreview(args.propertyId, args.category, args.amountCents, tier),
            CATALOG_TTL_SECONDS,
            () =>
              quoteForPurchase(context.db, {
                propertyId: args.propertyId,
                category: args.category,
                amountCents: args.amountCents,
                tier,
              }),
          );
        }),
    }),

    reservations: t.field({
      type: [ReservationType],
      resolve: (_parent, _args, context) =>
        run(async () => {
          const account = requireAccount(context);
          return listReservations(context.db, account.id);
        }),
    }),

    limits: t.field({
      type: PlayLimitsType,
      resolve: (_parent, _args, context) =>
        run(async () => {
          const account = requireAccount(context);
          return toPlayLimits(await getLimits(context.db, account.id));
        }),
    }),

    playForecast: t.field({
      type: PlayForecastType,
      nullable: false,
      description:
        "Pace forecast for the signed-in member: recorded spend rate, projected cap arrival, the points it adds, the tier that lands on and the visits left to the next rung.",
      resolve: (_parent, _args, context) =>
        run(async () => {
          const account = requireAccount(context);
          return getPlayForecast(context.db, account.id);
        }),
    }),
  }),
});

builder.mutationType({
  fields: (t) => ({
    login: t.field({
      type: AccountType,
      args: {
        email: t.arg.string({ required: true }),
        password: t.arg.string({ required: true }),
      },
      resolve: (_parent, args, context) =>
        run(async () => {
          const account = await authenticate(context.db, args.email, args.password);
          if (!account) throw apiError("unauthorized", "Invalid email or password");
          startSession(context, account);
          return account;
        }),
    }),

    loginWithToken: t.field({
      type: AuthSessionType,
      description:
        "Native sign-in. Returns the signed session token as well as setting the cookie, so a client on a different origin can use `Authorization: Bearer`.",
      args: {
        email: t.arg.string({ required: true }),
        password: t.arg.string({ required: true }),
      },
      resolve: (_parent, args, context) =>
        run(async () => {
          const account = await authenticate(context.db, args.email, args.password);
          if (!account) throw apiError("unauthorized", "Invalid email or password");
          return { token: startSession(context, account), account };
        }),
    }),

    logout: t.field({
      type: "Boolean",
      resolve: (_parent, _args, context) => {
        context.cookies.push("session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0");
        return true;
      },
    }),

    signUp: t.field({
      type: AccountType,
      description:
        "Public guest sign-up. Always creates a GUEST in the demo group, an empty wallet, and signs the new member in.",
      args: {
        email: t.arg.string({ required: true }),
        password: t.arg.string({ required: true }),
        displayName: t.arg.string({ required: true }),
      },
      resolve: (_parent, args, context) =>
        run(async () => {
          const account = await registerGuest(context.db, {
            email: args.email,
            password: args.password,
            displayName: args.displayName,
          });
          startSession(context, account);
          return account;
        }),
    }),

    signUpWithToken: t.field({
      type: AuthSessionType,
      description:
        "Native guest sign-up. Creates a GUEST in the demo group and returns a bearer session token as well as the cookie.",
      args: {
        email: t.arg.string({ required: true }),
        password: t.arg.string({ required: true }),
        displayName: t.arg.string({ required: true }),
      },
      resolve: (_parent, args, context) =>
        run(async () => {
          const account = await registerGuest(context.db, {
            email: args.email,
            password: args.password,
            displayName: args.displayName,
          });
          return { token: startSession(context, account), account };
        }),
    }),

    bookShow: t.field({
      type: BookingResultType,
      args: {
        showId: t.arg.id({ required: true }),
        seats: t.arg.int({ required: true }),
      },
      resolve: (_parent, args, context) =>
        run(async () => {
          const account = requireAccount(context);
          // Clients should send Idempotency-Key so retries replay; without one
          // we mint a per-request key and still go through claim/complete.
          const key = context.idempotencyKey?.trim() || `book:${account.id}:${randomUUID()}`;

          const requestHash = createHash("sha256")
            .update(`${account.id}:${args.showId}:${args.seats}`)
            .digest("hex");

          const stored = await storedBookingReplay(context, key, requestHash);
          if (stored) return stored;

          const claim = await claimBookingKey(context, key, account.id, requestHash);
          if (claim.replay !== null) {
            if (isBookingResult(claim.replay)) return claim.replay;
            throw apiError(
              "invalid_state",
              "This Idempotency-Key is already in flight or has no stored response",
            );
          }

          const result = await createReservation(context.db, {
            accountId: account.id,
            showId: args.showId,
            seats: args.seats,
          }).catch(async (error: unknown) => {
            // A failed booking must not poison retries with the same key.
            await context.db
              .delete(tables.idempotencyKeys)
              .where(eq(tables.idempotencyKeys.key, key));
            return mapDomainError(error);
          });

          const booking: BookingResultView = {
            reservation: result.reservation,
            earn: result.quote,
          };
          await completeIdempotency(context.db, key, { ...booking });
          return booking;
        }),
    }),

    cancelReservation: t.field({
      type: ReservationType,
      args: { id: t.arg.id({ required: true }) },
      resolve: (_parent, args, context) =>
        run(async () => {
          const account = requireAccount(context);
          const [reservation] = await context.db
            .select()
            .from(tables.reservations)
            .where(eq(tables.reservations.id, args.id));
          if (!reservation) throw apiError("not_found", "Reservation not found");
          if (
            reservation.accountId !== account.id &&
            !canActOnProperty(account, reservation.propertyId)
          ) {
            throw apiError("forbidden", "You cannot cancel this reservation");
          }

          const result = await cancelReservation(context.db, args.id);
          if (!result.reservation) throw apiError("not_found", "Reservation not found");
          const [full] = await context.db
            .select()
            .from(tables.reservations)
            .where(eq(tables.reservations.id, args.id));
          if (!full) throw apiError("not_found", "Reservation not found");
          return full;
        }),
    }),

    checkInReservation: t.field({
      type: CheckInResultType,
      description:
        "STAFF, PROPERTY_ADMIN or GROUP_ADMIN. Property-scoped roles are pinned to their property. Pass `passToken` when the pass came from a QR scan.",
      args: {
        id: t.arg.id({ required: true }),
        passToken: t.arg.string({
          required: false,
          description: "`hd1:` payload from the guest's QR pass. Verified before any write.",
        }),
      },
      resolve: (_parent, args, context) =>
        run(async () => {
          const account = requireStaff(context);
          const [reservation] = await context.db
            .select()
            .from(tables.reservations)
            .where(eq(tables.reservations.id, args.id));
          if (!reservation) throw apiError("not_found", "Reservation not found");
          assertPropertyScope(account, reservation.propertyId);

          if (args.passToken != null && args.passToken.length > 0) {
            const verdict = verifyPassToken(args.passToken, {
              reservationId: reservation.id,
              accountId: reservation.accountId,
              propertyId: reservation.propertyId,
            });
            if (!verdict.ok) {
              if (verdict.reason === "expired") {
                throw apiError("pass_expired", "This pass has expired. Ask the guest to refresh it.");
              }
              throw apiError("pass_invalid", "This pass is not valid for this reservation.");
            }
          }

          const result = await checkInReservation(context.db, args.id);
          const [full] = await context.db
            .select()
            .from(tables.reservations)
            .where(eq(tables.reservations.id, args.id));
          if (!full) throw apiError("not_found", "Reservation not found");
          return {
            reservation: full,
            credited: result.credited,
            alreadyCheckedIn: result.alreadyCheckedIn,
          };
        }),
    }),

    createTeamMember: t.field({
      type: TeamMemberType,
      description:
        "GROUP_ADMIN may create STAFF/PROPERTY_ADMIN at any property in the group; PROPERTY_ADMIN may create STAFF only at its own property.",
      args: {
        email: t.arg.string({ required: true }),
        password: t.arg.string({ required: true }),
        displayName: t.arg.string({ required: true }),
        role: t.arg({ type: AccountRoleEnum, required: true }),
        propertyId: t.arg.id({ required: false }),
      },
      resolve: (_parent, args, context) =>
        run(async () => {
          const account = requireAdmin(context);
          if (args.role !== "STAFF" && args.role !== "PROPERTY_ADMIN") {
            throw apiError("forbidden", "Only STAFF and PROPERTY_ADMIN accounts can be created");
          }
          if (!args.propertyId) {
            throw apiError("invalid_state", "A property is required for staff accounts");
          }
          if (account.role === "PROPERTY_ADMIN") {
            if (args.role !== "STAFF") {
              throw apiError("forbidden", "Property admins may only create STAFF");
            }
            if (args.propertyId !== account.propertyId) {
              throw apiError(
                "forbidden",
                "Property admins may only create staff at their own property",
              );
            }
          }

          await assertPropertyInGroup(context, args.propertyId, account.groupId);

          return createTeamMember(context.db, {
            groupId: account.groupId,
            email: args.email,
            password: args.password,
            displayName: args.displayName,
            role: args.role,
            propertyId: args.propertyId,
          });
        }),
    }),

    setTeamMemberActive: t.field({
      type: TeamMemberType,
      description:
        "Suspend or reactivate a STAFF account. A PROPERTY_ADMIN manages STAFF at its own property only; a GROUP_ADMIN manages either role. Never self, never GROUP_ADMIN.",
      args: {
        accountId: t.arg.id({ required: true }),
        active: t.arg.boolean({ required: true }),
      },
      resolve: (_parent, args, context) =>
        run(async () => {
          const account = requireAdmin(context);
          const [target] = await context.db
            .select()
            .from(tables.accounts)
            .where(eq(tables.accounts.id, args.accountId));
          if (!target || target.groupId !== account.groupId) {
            throw apiError("not_found", "Account not found");
          }
          if (target.id === account.id) {
            throw apiError("forbidden", "You cannot change your own status");
          }
          if (target.role !== "STAFF" && target.role !== "PROPERTY_ADMIN") {
            throw apiError("forbidden", "Only staff and property admins can be suspended here");
          }
          if (account.role === "PROPERTY_ADMIN") {
            if (target.role !== "STAFF") {
              throw apiError("forbidden", "Property admins may only manage staff accounts");
            }
            if (target.propertyId !== account.propertyId) {
              throw apiError("forbidden", "Property admins may only manage their own property");
            }
          }

          return setTeamMemberActive(context.db, {
            groupId: account.groupId,
            actorId: account.id,
            accountId: target.id,
            active: args.active,
          });
        }),
    }),

    updateTeamMember: t.field({
      type: TeamMemberType,
      nullable: false,
      description:
        "Edit a STAFF/PROPERTY_ADMIN display name, role or password. GROUP_ADMIN may assign either managed role anywhere in the group; PROPERTY_ADMIN may only edit STAFF name/password at its own property and can never assign roles or touch a peer admin.",
      args: {
        accountId: t.arg.id({ required: true }),
        displayName: t.arg.string({ required: false }),
        role: t.arg({ type: AccountRoleEnum, required: false }),
        password: t.arg.string({ required: false }),
      },
      resolve: (_parent, args, context) =>
        run(async () => {
          const account = requireAdmin(context);
          const [target] = await context.db
            .select()
            .from(tables.accounts)
            .where(eq(tables.accounts.id, args.accountId));
          if (!target || target.groupId !== account.groupId) {
            throw apiError("not_found", "Account not found");
          }
          if (target.role !== "STAFF" && target.role !== "PROPERTY_ADMIN") {
            throw apiError("forbidden", "Only staff and property admins can be edited here");
          }
          if (args.role != null && args.role !== "STAFF" && args.role !== "PROPERTY_ADMIN") {
            throw apiError("forbidden", "Only STAFF and PROPERTY_ADMIN roles can be assigned");
          }
          if (account.role === "PROPERTY_ADMIN") {
            if (target.role !== "STAFF") {
              throw apiError("forbidden", "Property admins may only edit staff accounts");
            }
            if (target.propertyId !== account.propertyId) {
              throw apiError("forbidden", "Property admins may only manage their own property");
            }
            if (args.role != null) {
              throw apiError("forbidden", "Only a group admin can assign or change roles");
            }
          }

          return updateTeamMember(context.db, {
            groupId: account.groupId,
            actorId: account.id,
            scopePropertyId: account.role === "GROUP_ADMIN" ? null : account.propertyId,
            accountId: target.id,
            displayName: args.displayName ?? undefined,
            role: args.role ?? undefined,
            password: args.password ?? undefined,
          });
        }),
    }),

    deleteTeamMember: t.field({
      type: "Boolean",
      nullable: false,
      description:
        "Soft-delete a STAFF or PROPERTY_ADMIN. PROPERTY_ADMIN may delete STAFF at its own property only; GROUP_ADMIN may delete STAFF or PROPERTY_ADMIN anywhere in the group. Never self, never GROUP_ADMIN.",
      args: { accountId: t.arg.id({ required: true }) },
      resolve: (_parent, args, context) =>
        run(async () => {
          const account = requireAdmin(context);
          const [target] = await context.db
            .select()
            .from(tables.accounts)
            .where(eq(tables.accounts.id, args.accountId));
          if (!target || target.groupId !== account.groupId) {
            throw apiError("not_found", "Account not found");
          }
          if (target.id === account.id) {
            throw apiError("forbidden", "You cannot delete your own account");
          }
          if (target.role !== "STAFF" && target.role !== "PROPERTY_ADMIN") {
            throw apiError("forbidden", "Only staff and property admins can be deleted here");
          }
          if (account.role === "PROPERTY_ADMIN") {
            if (!account.propertyId) throw apiError("forbidden", "Admin has no property scope");
            if (target.role !== "STAFF") {
              throw apiError("forbidden", "Property admins may only delete staff accounts");
            }
            if (target.propertyId !== account.propertyId) {
              throw apiError(
                "forbidden",
                "Property admins may only delete staff at their own property",
              );
            }
          }

          await deleteTeamMember(context.db, {
            groupId: account.groupId,
            actorId: account.id,
            scopePropertyId: account.role === "GROUP_ADMIN" ? null : account.propertyId,
            accountId: target.id,
          });
          return true;
        }),
    }),

    createProperty: t.field({
      type: PropertyType,
      description:
        "Create a property with its full earn ladder (rules, boost bands, thresholds). GROUP_ADMIN only.",
      args: {
        name: t.arg.string({ required: true }),
        slug: t.arg.string({ required: false }),
        timezone: t.arg.string({ required: false }),
        currency: t.arg.string({ required: false }),
        occupancyPct: t.arg.float({ required: false }),
        baseCoinsPerDollar: t.arg.float({ required: false }),
      },
      resolve: (_parent, args, context) =>
        run(async () => {
          const account = requireGroupAdmin(context);
          return createProperty(context.db, {
            groupId: account.groupId,
            name: args.name,
            slug: args.slug ?? undefined,
            timezone: args.timezone ?? undefined,
            currency: args.currency ?? undefined,
            occupancyPct: args.occupancyPct ?? undefined,
            baseCoinsPerDollar: args.baseCoinsPerDollar ?? undefined,
          });
        }),
    }),

    updateProperty: t.field({
      type: PropertyType,
      description: "Edit a property's profile, status or occupancy. GROUP_ADMIN only.",
      args: {
        propertyId: t.arg.id({ required: true }),
        name: t.arg.string({ required: false }),
        timezone: t.arg.string({ required: false }),
        currency: t.arg.string({ required: false }),
        status: t.arg({ type: PropertyStatusEnum, required: false }),
        occupancyPct: t.arg.float({ required: false }),
        offerTitle: t.arg.string({ required: false }),
      },
      resolve: (_parent, args, context) =>
        run(async () => {
          const account = requireGroupAdmin(context);
          return updateProperty(context.db, {
            groupId: account.groupId,
            propertyId: args.propertyId,
            name: args.name ?? undefined,
            timezone: args.timezone ?? undefined,
            currency: args.currency ?? undefined,
            status: args.status ?? undefined,
            occupancyPct: args.occupancyPct ?? undefined,
            offerTitle: args.offerTitle ?? undefined,
          });
        }),
    }),

    deleteProperty: t.field({
      type: "Boolean",
      nullable: false,
      description:
        "Hard-delete a property with no reservation or ledger history. GROUP_ADMIN only; archive it instead when history exists.",
      args: { propertyId: t.arg.id({ required: true }) },
      resolve: (_parent, args, context) =>
        run(async () => {
          const account = requireGroupAdmin(context);
          return deleteProperty(context.db, {
            groupId: account.groupId,
            propertyId: args.propertyId,
          });
        }),
    }),

    setPropertyCoinsOffer: t.field({
      type: PropertyType,
      description:
        "Set the coins-per-dollar offer for all non-gaming categories plus an optional promo boost. GROUP_ADMIN only.",
      args: {
        propertyId: t.arg.id({ required: true }),
        coinsPerDollar: t.arg.float({ required: true }),
        boostMultiplier: t.arg.float({ required: false }),
        offerTitle: t.arg.string({ required: false }),
      },
      resolve: (_parent, args, context) =>
        run(async () => {
          const account = requireGroupAdmin(context);
          return setPropertyCoinsOffer(context.db, {
            groupId: account.groupId,
            propertyId: args.propertyId,
            coinsPerDollar: args.coinsPerDollar,
            boostMultiplier: args.boostMultiplier ?? undefined,
            offerTitle: args.offerTitle ?? undefined,
          });
        }),
    }),

    changePassword: t.field({
      type: "Boolean",
      nullable: false,
      description:
        "Change the signed-in account's own password. The current password must verify; the new one is hashed before it is stored.",
      args: {
        currentPassword: t.arg.string({ required: true }),
        newPassword: t.arg.string({ required: true }),
      },
      resolve: (_parent, args, context) =>
        run(async () => {
          const account = requireAccount(context);
          return changePassword(context.db, {
            accountId: account.id,
            currentPassword: args.currentPassword,
            newPassword: args.newPassword,
          });
        }),
    }),

    updateProfile: t.field({
      type: AccountType,
      nullable: false,
      description: "Change the signed-in account's display name.",
      args: { displayName: t.arg.string({ required: true }) },
      resolve: (_parent, args, context) =>
        run(async () => {
          const account = requireAccount(context);
          return updateProfile(context.db, {
            accountId: account.id,
            displayName: args.displayName,
          });
        }),
    }),

    createVenue: t.field({
      type: ShowType,
      description:
        "STAFF or PROPERTY_ADMIN at their own property; GROUP_ADMIN at any property in the group. Writes the show and show.created together.",
      args: {
        propertyId: t.arg.id({ required: true }),
        title: t.arg.string({ required: true }),
        kind: t.arg({ type: VenueKindEnum, required: true }),
        startsAt: t.arg({ type: DateTimeScalar, required: true }),
        capacity: t.arg.int({ required: true }),
        priceCents: t.arg.int({ required: true }),
      },
      resolve: (_parent, args, context) =>
        run(async () => {
          const account = requireStaff(context);
          if (
            (account.role === "STAFF" || account.role === "PROPERTY_ADMIN") &&
            (!account.propertyId || account.propertyId !== args.propertyId)
          ) {
            throw apiError("forbidden", "Staff may only create venues at their own property");
          }

          await assertPropertyInGroup(context, args.propertyId, account.groupId);

          return createVenue(context.db, {
            propertyId: args.propertyId,
            title: args.title,
            kind: args.kind,
            startsAt: args.startsAt,
            capacity: args.capacity,
            priceCents: args.priceCents,
          });
        }),
    }),

    updateVenue: t.field({
      type: ShowType,
      nullable: false,
      description:
        "Edit a venue's title, kind, start time, capacity or price. The slug is stable. STAFF or PROPERTY_ADMIN only at their own property; GROUP_ADMIN anywhere in the group. A capacity below the seats already sold is refused.",
      args: {
        venueId: t.arg.id({ required: true }),
        title: t.arg.string({ required: false }),
        kind: t.arg({ type: VenueKindEnum, required: false }),
        startsAt: t.arg({ type: DateTimeScalar, required: false }),
        capacity: t.arg.int({ required: false }),
        priceCents: t.arg.int({ required: false }),
      },
      resolve: (_parent, args, context) =>
        run(async () => {
          const account = requireStaff(context);
          const [show] = await context.db
            .select()
            .from(tables.shows)
            .where(eq(tables.shows.id, args.venueId));
          if (!show) throw apiError("not_found", "Venue not found");
          if (
            (account.role === "STAFF" || account.role === "PROPERTY_ADMIN") &&
            (!account.propertyId || account.propertyId !== show.propertyId)
          ) {
            throw apiError("forbidden", "Staff may only edit venues at their own property");
          }
          await assertPropertyInGroup(context, show.propertyId, account.groupId);

          return updateVenue(context.db, {
            propertyId: show.propertyId,
            venueId: show.id,
            title: args.title ?? undefined,
            kind: args.kind ?? undefined,
            startsAt: args.startsAt ?? undefined,
            capacity: args.capacity ?? undefined,
            priceCents: args.priceCents ?? undefined,
          });
        }),
    }),

    deleteVenue: t.field({
      type: "Boolean",
      nullable: false,
      description:
        "Delete a venue. GROUP_ADMIN anywhere in the group; PROPERTY_ADMIN only at its own property. Refused while any reservation references it.",
      args: { venueId: t.arg.id({ required: true }) },
      resolve: (_parent, args, context) =>
        run(async () => {
          const account = requireAdmin(context);
          const [show] = await context.db
            .select()
            .from(tables.shows)
            .where(eq(tables.shows.id, args.venueId));
          if (!show) throw apiError("not_found", "Venue not found");
          if (account.role === "PROPERTY_ADMIN" && account.propertyId !== show.propertyId) {
            throw apiError(
              "forbidden",
              "Property admins may only delete venues at their own property",
            );
          }
          await assertPropertyInGroup(context, show.propertyId, account.groupId);

          return deleteVenue(context.db, {
            propertyId: show.propertyId,
            venueId: show.id,
          });
        }),
    }),

    redeemPerk: t.field({
      type: RedeemResultType,
      description:
        "Redeem a perk for a signed voucher: the redemption row, the point debit and `perk.voucher_issued` are one transaction.",
      args: { perkId: t.arg.id({ required: true }) },
      resolve: (_parent, args, context) =>
        run(async () => {
          const account = requireAccount(context);
          const [perk] = await context.db
            .select()
            .from(tables.perks)
            .where(eq(tables.perks.id, args.perkId));
          if (!perk) throw apiError("not_found", "Perk not found");

          // Group-wide perks have no property of their own; tag the ledger with
          // the member's property or the group's first property for reporting.
          let propertyId = perk.propertyId ?? account.propertyId;
          if (!propertyId) {
            const [first] = await context.db
              .select({ id: tables.properties.id })
              .from(tables.properties)
              .where(eq(tables.properties.groupId, account.groupId))
              .orderBy(asc(tables.properties.slug))
              .limit(1);
            if (!first) throw apiError("not_found", "No property available for ledger tagging");
            propertyId = first.id;
          }

          const result = await redeemPerkTx(context.db, {
            accountId: account.id,
            perkId: args.perkId,
            propertyId,
            idempotencyKey: `perk:${perk.id}:${account.id}`,
          });

          const propertyName =
            result.redemption.propertyId === null
              ? null
              : ((await context.propertyLoader.load(result.redemption.propertyId))?.name ?? null);

          return {
            perk: result.perk,
            wallet: result.wallet,
            pointsSpent: result.perk.pointCost,
            voucher: toPerkVoucherView(
              result.redemption,
              result.perk,
              account.displayName,
              propertyName,
            ),
          };
        }),
    }),

    redeemPerkVoucher: t.field({
      type: RedeemPerkVoucherResultType,
      description:
        "STAFF, PROPERTY_ADMIN or GROUP_ADMIN validates a scanned `hp1:` voucher. Property perks only validate at their property; group-wide perks validate anywhere. A replay returns `alreadyRedeemed: true` and writes no second event.",
      args: {
        token: t.arg.string({
          required: true,
          description: "`hp1:` payload from the guest's perk voucher QR.",
        }),
      },
      resolve: (_parent, args, context) =>
        run(async () => {
          const actor = requireStaff(context);
          const parsed = parsePerkToken(args.token);
          if (!parsed) throw apiError("perk_invalid", "This perk voucher is not valid.");

          const voucher = await getPerkVoucher(context.db, parsed.redemptionId);
          if (!voucher) throw apiError("perk_invalid", "This perk voucher is not valid.");

          const verdict = verifyPerkToken(
            args.token,
            {
              redemptionId: voucher.id,
              accountId: voucher.accountId,
              perkId: voucher.perkId,
            },
            voucher.expiresAt,
          );
          if (!verdict.ok) {
            if (verdict.reason === "expired") {
              throw apiError("perk_expired", "This perk voucher has expired.");
            }
            throw apiError("perk_invalid", "This perk voucher is not valid.");
          }

          // A null property id means the perk is group-wide: valid anywhere.
          if (voucher.propertyId !== null) assertPropertyScope(actor, voucher.propertyId);

          const result = await markPerkVoucherRedeemed(context.db, {
            redemptionId: voucher.id,
            actorId: actor.id,
          }).catch((error: unknown) => {
            if (error instanceof InvalidStateError && /expired/i.test(error.message)) {
              throw apiError("perk_expired", "This perk voucher has expired.");
            }
            return mapDomainError(error);
          });

          return { voucher: result.voucher, alreadyRedeemed: result.alreadyRedeemed };
        }),
    }),

    topUp: t.field({
      type: TopUpResultType,
      description:
        "Stored-value top-up. Rejected while the group-wide play limit is locked or at the cap.",
      args: { amountCents: t.arg.int({ required: true }) },
      resolve: (_parent, args, context) =>
        run(async () => {
          const account = requireAccount(context);
          const key = context.idempotencyKey?.trim() || `topup:${account.id}:${randomUUID()}`;
          const result = await topUpWallet(context.db, {
            accountId: account.id,
            amountCents: args.amountCents,
            idempotencyKey: key,
          });
          return result;
        }),
    }),

    setLimits: t.field({
      type: PlayLimitsType,
      args: {
        dailyCapCents: t.arg.int({ required: false }),
        sessionLimitMinutes: t.arg.int({ required: false }),
      },
      resolve: (_parent, args, context) =>
        run(async () => {
          const account = requireAccount(context);
          if (args.dailyCapCents != null && args.dailyCapCents < 0) {
            throw apiError("invalid_state", "dailyCapCents cannot be negative");
          }
          if (args.sessionLimitMinutes != null && args.sessionLimitMinutes < 0) {
            throw apiError("invalid_state", "sessionLimitMinutes cannot be negative");
          }

          const input: { dailyCapCents?: number | null; sessionLimitMinutes?: number | null } = {};
          if (args.dailyCapCents !== undefined) input.dailyCapCents = args.dailyCapCents;
          if (args.sessionLimitMinutes !== undefined) {
            input.sessionLimitMinutes = args.sessionLimitMinutes;
          }

          return toPlayLimits(await setLimits(context.db, account.id, input));
        }),
    }),

    simulateSpend: t.field({
      type: PlayLimitsType,
      description:
        "Demo only. Any signed-in member may simulate spend, but only against their own group-wide limit row. Debits stored value and is idempotent on Idempotency-Key.",
      args: { amountCents: t.arg.int({ required: true }) },
      resolve: (_parent, args, context) =>
        run(async () => {
          const account = requireAccount(context);
          const key = context.idempotencyKey?.trim() || `spend:${account.id}:${randomUUID()}`;
          const result = await simulateSpend(context.db, {
            accountId: account.id,
            amountCents: args.amountCents,
            idempotencyKey: key,
          });
          return toPlayLimits(result.limits);
        }),
    }),

    unlockMember: t.field({
      type: MemberLockType,
      nullable: false,
      description:
        "Clear a locked guest's play limit and today's spend (STAFF, PROPERTY_ADMIN or GROUP_ADMIN in the same group). Writes `limit.unlocked`.",
      args: { accountId: t.arg.id({ required: true }) },
      resolve: (_parent, args, context) =>
        run(async () => {
          const account = requireStaff(context);
          const [target] = await context.db
            .select()
            .from(tables.accounts)
            .where(eq(tables.accounts.id, args.accountId));
          if (!target || target.groupId !== account.groupId) {
            throw apiError("not_found", "Member not found");
          }
          if (target.role !== "GUEST") {
            throw apiError("forbidden", "Only guest members can be unlocked");
          }

          await unlockMember(context.db, { accountId: target.id, actorId: account.id });

          const [row] = await context.db
            .select(memberLockSelection)
            .from(tables.playLimits)
            .innerJoin(tables.accounts, eq(tables.accounts.id, tables.playLimits.accountId))
            .leftJoin(tables.properties, eq(tables.properties.id, tables.accounts.propertyId))
            .where(eq(tables.accounts.id, target.id));
          if (!row) throw apiError("not_found", "Member lock not found");
          return toMemberLock(row);
        }),
    }),

    createLoyaltyTier: t.field({
      type: LoyaltyTierType,
      description:
        "Add a rung to the group's loyalty ladder and reclassify every wallet. Property or group admin role required.",
      args: {
        name: t.arg.string({ required: true }),
        minTierCredits: t.arg.int({ required: true }),
      },
      resolve: (_parent, args, context) =>
        run(async () => {
          const account = requireAdmin(context);
          return createTier(context.db, {
            groupId: account.groupId,
            name: args.name,
            minTierCredits: args.minTierCredits,
          });
        }),
    }),

    updateLoyaltyTier: t.field({
      type: LoyaltyTierType,
      description:
        "Rename a rung or move its threshold, then reclassify every wallet in the group. Property or group admin role required.",
      args: {
        tierId: t.arg.id({ required: true }),
        name: t.arg.string({ required: false }),
        minTierCredits: t.arg.int({ required: false }),
      },
      resolve: (_parent, args, context) =>
        run(async () => {
          const account = requireAdmin(context);
          return updateTier(context.db, {
            groupId: account.groupId,
            tierId: args.tierId,
            name: args.name ?? undefined,
            minTierCredits: args.minTierCredits ?? undefined,
          });
        }),
    }),

    deleteLoyaltyTier: t.field({
      type: "Boolean",
      nullable: false,
      description:
        "Remove a rung and reclassify the group. Refused for the last rung and the only zero-credit starting rung. Property or group admin role required.",
      args: { tierId: t.arg.id({ required: true }) },
      resolve: (_parent, args, context) =>
        run(async () => {
          const account = requireAdmin(context);
          return deleteTier(context.db, { groupId: account.groupId, tierId: args.tierId });
        }),
    }),

    setOccupancy: t.field({
      type: PropertyType,
      description:
        "GROUP_ADMIN may change any property; PROPERTY_ADMIN only their own. Writes property_metrics and the outbox in one transaction.",
      args: {
        propertyId: t.arg.id({ required: true }),
        occupancyPct: t.arg.float({ required: true }),
      },
      resolve: (_parent, args, context) =>
        run(async () => {
          const account = requireAccount(context);
          if (account.role !== "GROUP_ADMIN" && account.role !== "PROPERTY_ADMIN") {
            throw apiError("forbidden", "Admin role required");
          }
          if (account.role === "PROPERTY_ADMIN" && account.propertyId !== args.propertyId) {
            throw apiError("forbidden", "Property admins may only edit their own property");
          }
          if (
            !Number.isFinite(args.occupancyPct) ||
            args.occupancyPct < 0 ||
            args.occupancyPct > 100
          ) {
            throw apiError("invalid_state", "occupancyPct must be between 0 and 100");
          }

          return context.db.transaction(async (tx) => {
            const [property] = await tx
              .select()
              .from(tables.properties)
              .where(eq(tables.properties.id, args.propertyId));
            if (!property) throw apiError("not_found", "Property not found");

            const [existing] = await tx
              .select()
              .from(tables.propertyMetrics)
              .where(eq(tables.propertyMetrics.propertyId, args.propertyId));

            let version: number;
            if (existing) {
              const [updated] = await tx
                .update(tables.propertyMetrics)
                .set({
                  occupancyPct: args.occupancyPct,
                  source: "ADMIN",
                  measuredAt: new Date(),
                  version: sql`${tables.propertyMetrics.version} + 1`,
                })
                .where(eq(tables.propertyMetrics.propertyId, args.propertyId))
                .returning();
              if (!updated) throw apiError("not_found", "Property metrics not found");
              version = updated.version;
            } else {
              const [inserted] = await tx
                .insert(tables.propertyMetrics)
                .values({
                  propertyId: args.propertyId,
                  occupancyPct: args.occupancyPct,
                  source: "ADMIN",
                  version: 1,
                })
                .returning();
              if (!inserted)
                throw apiError("invalid_state", "Property metrics insert returned nothing");
              version = inserted.version;
            }

            await writeOutbox(tx, {
              aggregateType: "property",
              aggregateId: args.propertyId,
              eventType: "property.occupancy_changed",
              payload: {
                propertyId: args.propertyId,
                occupancyPct: args.occupancyPct,
                source: "ADMIN",
                version,
              },
            });

            const rates = await readPropertyWithRates(tx, args.propertyId);
            if (!rates) throw apiError("not_found", "Property not found");
            return rates;
          });
        }),
    }),
  }),
});

export const graphqlSchema = builder.toSchema();
