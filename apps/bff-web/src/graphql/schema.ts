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
  createReservation,
  createTeamMember,
  createVenue,
  debitWallet,
  deleteVenue,
  getLimits,
  getWallet,
  listLedger,
  topUpWallet,
  listReservations,
  listTeam,
  quoteForPurchase,
  recordSpend,
  registerGuest,
  schema as tables,
  sessionCookie,
  setLimits,
  setTeamMemberActive,
  signSession,
  updateProfile,
  updateTeamMember,
  updateVenue,
  writeOutbox,
} from "@resort/core";
import type { TeamMember } from "@resort/core";
import { and, asc, eq, isNull, or, sql } from "drizzle-orm";

import type { GraphQLContext, PropertyRecord } from "./context.js";
import { apiError, isUniqueViolation, mapDomainError } from "./errors.js";
import { issuePassToken, verifyPassToken } from "./pass-token.js";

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
};

const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

const builder = new SchemaBuilder<{
  Context: GraphQLContext;
  Scalars: { DateTime: { Input: Date; Output: Date | string } };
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

const TierEnum = builder.enumType("Tier", {
  values: ["SILVER", "GOLD", "PLATINUM", "CHAIRMAN"] as const,
});
const AccountRoleEnum = builder.enumType("AccountRole", {
  values: ["GUEST", "STAFF", "PROPERTY_ADMIN", "GROUP_ADMIN"] as const,
});
const AccountStatusEnum = builder.enumType("AccountStatus", {
  values: ["ACTIVE", "SUSPENDED", "DELETED"] as const,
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
    tier: t.field({ type: TierEnum, resolve: (wallet) => wallet.tier }),
    tierCredits: t.exposeInt("tierCredits"),
    version: t.exposeInt("version"),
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

const PropertyType = builder.objectRef<PropertyRecord>("Property").implement({
  fields: (t) => ({
    id: t.exposeID("id"),
    slug: t.exposeString("slug"),
    name: t.exposeString("name"),
    occupancyPct: t.exposeFloat("occupancyPct", { nullable: true }),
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

    properties: t.field({
      type: [PropertyType],
      resolve: (_parent, _args, context) =>
        run(async () => {
          const ids = await context.db
            .select({ id: tables.properties.id })
            .from(tables.properties)
            .orderBy(asc(tables.properties.slug));
          const records = await context.propertyLoader.loadMany(ids.map((row) => row.id));
          return records.filter(
            (record): record is PropertyRecord => record !== null && !(record instanceof Error),
          );
        }),
    }),

    shows: t.field({
      type: [ShowType],
      args: { propertyId: t.arg.id({ required: true }) },
      resolve: (_parent, args, context) =>
        run(async () => {
          const property = await context.propertyLoader.load(args.propertyId);
          if (!property) throw apiError("not_found", "Property not found");
          return context.db
            .select()
            .from(tables.shows)
            .where(eq(tables.shows.propertyId, args.propertyId))
            .orderBy(asc(tables.shows.startsAt));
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
          return context.db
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
            .orderBy(asc(tables.perks.name));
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
          return quoteForPurchase(context.db, {
            propertyId: args.propertyId,
            category: args.category,
            amountCents: args.amountCents,
            tier: wallet?.tier ?? "SILVER",
          });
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
        "Suspend or reactivate a STAFF/PROPERTY_ADMIN account. Never self, never GROUP_ADMIN, never across properties.",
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
          if (account.role === "PROPERTY_ADMIN" && target.propertyId !== account.propertyId) {
            throw apiError("forbidden", "Property admins may only manage their own property");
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
        "Edit a STAFF/PROPERTY_ADMIN display name, role or password. GROUP_ADMIN may assign either managed role anywhere in the group; PROPERTY_ADMIN may only edit name/password for its own property and can never assign roles.",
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
        "GROUP_ADMIN at any property in the group; PROPERTY_ADMIN only at its own property. Writes the show and show.created together.",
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
          const account = requireAdmin(context);
          if (account.role === "PROPERTY_ADMIN" && account.propertyId !== args.propertyId) {
            throw apiError("forbidden", "Property admins may only create venues at their own property");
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
        "Edit a venue's title, kind, start time, capacity or price. The slug is stable. GROUP_ADMIN anywhere in the group; PROPERTY_ADMIN only at its own property. A capacity below the seats already sold is refused.",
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
          const account = requireAdmin(context);
          const [show] = await context.db
            .select()
            .from(tables.shows)
            .where(eq(tables.shows.id, args.venueId));
          if (!show) throw apiError("not_found", "Venue not found");
          if (account.role === "PROPERTY_ADMIN" && account.propertyId !== show.propertyId) {
            throw apiError("forbidden", "Property admins may only edit venues at their own property");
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
      args: { perkId: t.arg.id({ required: true }) },
      resolve: (_parent, args, context) =>
        run(async () => {
          const account = requireAccount(context);
          const [perk] = await context.db
            .select()
            .from(tables.perks)
            .where(eq(tables.perks.id, args.perkId));
          if (!perk) throw apiError("not_found", "Perk not found");
          if (!perk.active) throw apiError("invalid_state", "This perk is not available");

          const idempotencyKey = `perk:${perk.id}:${account.id}`;
          const [alreadyRedeemed] = await context.db
            .select({ id: tables.loyaltyLedger.id })
            .from(tables.loyaltyLedger)
            .where(eq(tables.loyaltyLedger.idempotencyKey, idempotencyKey));
          if (alreadyRedeemed) {
            throw apiError("invalid_state", "This perk has already been redeemed");
          }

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

          const mutation = await debitWallet(context.db, {
            accountId: account.id,
            propertyId,
            points: perk.pointCost,
            source: "COMP",
            refType: "perk",
            refId: perk.id,
            idempotencyKey,
            reason: `perk redemption: ${perk.name}`,
          });

          return { perk, wallet: mutation.wallet, pointsSpent: perk.pointCost };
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
        "Demo only. Any signed-in member may simulate spend, but only against their own group-wide limit row.",
      args: { amountCents: t.arg.int({ required: true }) },
      resolve: (_parent, args, context) =>
        run(async () => {
          const account = requireAccount(context);
          if (!(await getLimits(context.db, account.id))) {
            await setLimits(context.db, account.id, {});
          }
          const result = await recordSpend(context.db, account.id, args.amountCents);
          return toPlayLimits(result.limits);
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

            return {
              id: property.id,
              slug: property.slug,
              name: property.name,
              occupancyPct: args.occupancyPct,
            };
          });
        }),
    }),
  }),
});

export const graphqlSchema = builder.toSchema();
