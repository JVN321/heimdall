import {
  bigint,
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import type { Tier } from "@resort/contracts";

/* ────────────────────────── enums ────────────────────────── */

export const accountRoleEnum = pgEnum("account_role", [
  "GUEST",
  "STAFF",
  "PROPERTY_ADMIN",
  "GROUP_ADMIN",
]);
export const accountStatusEnum = pgEnum("account_status", ["ACTIVE", "SUSPENDED", "DELETED"]);
export const propertyStatusEnum = pgEnum("property_status", ["ACTIVE", "PAUSED", "ARCHIVED"]);
export const earnCategoryEnum = pgEnum("earn_category", [
  "ROOM",
  "DINING",
  "SHOW",
  "TABLE",
  "SPA",
  "GAMING",
  "PROMO",
  "COMP",
]);
export const entryTypeEnum = pgEnum("entry_type", ["CREDIT", "DEBIT"]);
export const ledgerSourceEnum = pgEnum("ledger_source", [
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
export const reservationStatusEnum = pgEnum("reservation_status", [
  "HELD",
  "CONFIRMED",
  "CHECKED_IN",
  "CANCELLED",
]);
export const venueKindEnum = pgEnum("venue_kind", ["SHOW", "DINING", "CABANA", "TABLE"]);
export const perkRedemptionStatusEnum = pgEnum("perk_redemption_status", ["ISSUED", "REDEEMED"]);

/* ────────────────────── multi-property ───────────────────── */

export const resortGroups = pgTable("resort_groups", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const properties = pgTable(
  "properties",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    groupId: uuid("group_id")
      .notNull()
      .references(() => resortGroups.id, { onDelete: "restrict" }),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    timezone: text("timezone").notNull().default("UTC"),
    currency: text("currency").notNull().default("INR"),
    status: propertyStatusEnum("status").notNull().default("ACTIVE"),
    /** Marketing headline for the coins-per-dollar offer shown to guests. */
    offerTitle: text("offer_title"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("properties_slug_uq").on(t.slug)],
);

/**
 * Occupancy signal. In production a PMS writes this; in the demo an admin
 * override or the legacy simulator does. `version` bumps the cache/CDC tag.
 */
export const propertyMetrics = pgTable(
  "property_metrics",
  {
    propertyId: uuid("property_id")
      .primaryKey()
      .references(() => properties.id, { onDelete: "cascade" }),
    occupancyPct: doublePrecision("occupancy_pct").notNull(),
    source: text("source").notNull().default("ADMIN"),
    measuredAt: timestamp("measured_at", { withTimezone: true }).notNull().defaultNow(),
    version: bigint("version", { mode: "number" }).notNull().default(1),
  },
  (t) => [check("occupancy_range", sql`${t.occupancyPct} >= 0 AND ${t.occupancyPct} <= 100`)],
);

/* ─────────────────────── accounts ────────────────────────── */

export const accounts = pgTable(
  "accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    groupId: uuid("group_id")
      .notNull()
      .references(() => resortGroups.id, { onDelete: "restrict" }),
    /** Pinned property for STAFF / PROPERTY_ADMIN. NULL for guests and group admins. */
    propertyId: uuid("property_id").references(() => properties.id, { onDelete: "set null" }),
    email: text("email").notNull(),
    displayName: text("display_name").notNull(),
    passwordHash: text("password_hash").notNull(),
    role: accountRoleEnum("role").notNull().default("GUEST"),
    status: accountStatusEnum("status").notNull().default("ACTIVE"),
    cageMemberId: text("cage_member_id"),
    locale: text("locale").notNull().default("en-US"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("accounts_email_uq").on(t.email),
    index("accounts_property_idx").on(t.propertyId),
  ],
);

export const passkeys = pgTable(
  "passkeys",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    credentialId: text("credential_id").notNull(),
    publicKey: text("public_key").notNull(),
    counter: integer("counter").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("passkeys_credential_uq").on(t.credentialId)],
);

/* ───────────────────── loyalty ───────────────────────────── */

/**
 * The group's loyalty ladder. `tier` on a wallet is derived from these rows:
 * highest `min_tier_credits` at or below the member's credits wins.
 */
export const loyaltyTiers = pgTable(
  "loyalty_tiers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    groupId: uuid("group_id")
      .notNull()
      .references(() => resortGroups.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    minTierCredits: integer("min_tier_credits").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("loyalty_tiers_group_name_uq").on(t.groupId, t.name),
    uniqueIndex("loyalty_tiers_group_threshold_uq").on(t.groupId, t.minTierCredits),
    check("loyalty_tiers_min_credits_non_negative", sql`${t.minTierCredits} >= 0`),
  ],
);

/** One wallet per member, group-wide. Gold at one property is Gold everywhere. */
export const loyaltyWallets = pgTable(
  "loyalty_wallets",
  {
    accountId: uuid("account_id")
      .primaryKey()
      .references(() => accounts.id, { onDelete: "cascade" }),
    points: integer("points").notNull().default(0),
    tierCredits: integer("tier_credits").notNull().default(0),
    /** Stored value in cents, topped up by the guest. Separate from loyalty points. */
    cashBalanceCents: integer("cash_balance_cents").notNull().default(0),
    /** Label from `loyalty_tiers`; text so admins can define their own ladder. */
    tier: text("tier").notNull().default("SILVER"),
    version: bigint("version", { mode: "number" }).notNull().default(1),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("wallet_points_non_negative", sql`${t.points} >= 0`),
    check("wallet_credits_non_negative", sql`${t.tierCredits} >= 0`),
    check("wallet_cash_balance_non_negative", sql`${t.cashBalanceCents} >= 0`),
  ],
);

/** Append-only. No wallet update may exist without a row here. */
export const loyaltyLedger = pgTable(
  "loyalty_ledger",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "restrict" }),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => properties.id, { onDelete: "restrict" }),
    entryType: entryTypeEnum("entry_type").notNull(),
    source: ledgerSourceEnum("source").notNull(),
    points: integer("points").notNull(),
    tierCredits: integer("tier_credits").notNull().default(0),
    multiplierBps: integer("multiplier_bps").notNull().default(10_000),
    moneyCents: integer("money_cents"),
    refType: text("ref_type"),
    refId: text("ref_id"),
    idempotencyKey: text("idempotency_key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("ledger_idempotency_uq").on(t.idempotencyKey),
    index("ledger_account_idx").on(t.accountId, t.createdAt),
    index("ledger_property_idx").on(t.propertyId, t.createdAt),
    check("ledger_points_positive", sql`${t.points} > 0`),
  ],
);

/**
 * Append-only record of real stored-value top-ups. The unique idempotency key
 * is the replay guard: a retried request must never credit cash twice.
 */
export const walletTopups = pgTable(
  "wallet_topups",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    amountCents: integer("amount_cents").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("wallet_topups_idempotency_uq").on(t.idempotencyKey),
    index("wallet_topups_account_idx").on(t.accountId, t.createdAt),
    check("wallet_topups_amount_positive", sql`${t.amountCents} > 0`),
  ],
);

/**
 * Append-only stored-value history. A top-up, a spend and a refund all land
 * here; the unique key is the replay guard for money movements.
 */
export const walletCashEntries = pgTable(
  "wallet_cash_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    entryType: entryTypeEnum("entry_type").notNull(),
    amountCents: integer("amount_cents").notNull(),
    reason: text("reason").notNull(),
    refType: text("ref_type"),
    refId: text("ref_id"),
    idempotencyKey: text("idempotency_key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("wallet_cash_entries_idempotency_uq").on(t.idempotencyKey),
    index("wallet_cash_entries_account_idx").on(t.accountId, t.createdAt),
    check("wallet_cash_entries_amount_positive", sql`${t.amountCents} > 0`),
  ],
);

/* ─────────────────── earn configuration ──────────────────── */

export const earnRules = pgTable(
  "earn_rules",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => properties.id, { onDelete: "cascade" }),
    category: earnCategoryEnum("category").notNull(),
    /** 100 bps = 1 point per $1. 10 pts/$1 = 1000. */
    baseRateBps: integer("base_rate_bps").notNull(),
    /** Extra bps per tier: {"GOLD": 2500, "PLATINUM": 5000}. */
    tierBonus: jsonb("tier_bonus").$type<Partial<Record<Tier, number>>>().notNull().default({}),
    validFrom: timestamp("valid_from", { withTimezone: true }).notNull().defaultNow(),
    validTo: timestamp("valid_to", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("earn_rules_uq").on(t.propertyId, t.category, t.validFrom),
    check("earn_rate_non_negative", sql`${t.baseRateBps} >= 0`),
  ],
);

/** Highest matching band wins. GAMING is never boosted (enforced in the engine + UI). */
export const boostBands = pgTable(
  "boost_bands",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => properties.id, { onDelete: "cascade" }),
    occupancyBelowPct: doublePrecision("occupancy_below_pct").notNull(),
    multiplierBps: integer("multiplier_bps").notNull(),
    dailyCapPoints: integer("daily_cap_points"),
    validFrom: timestamp("valid_from", { withTimezone: true }).notNull().defaultNow(),
    validTo: timestamp("valid_to", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("boost_bands_uq").on(t.propertyId, t.occupancyBelowPct),
    check("boost_multiplier_range", sql`${t.multiplierBps} BETWEEN 10000 AND 30000`),
  ],
);

export const earnThresholds = pgTable(
  "earn_thresholds",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => properties.id, { onDelete: "cascade" }),
    category: earnCategoryEnum("category").notNull(),
    minAmountCents: integer("min_amount_cents").notNull(),
    bonusPoints: integer("bonus_points").notNull(),
    validFrom: timestamp("valid_from", { withTimezone: true }).notNull().defaultNow(),
    validTo: timestamp("valid_to", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("earn_thresholds_uq").on(t.propertyId, t.category, t.minAmountCents),
    check("threshold_amount_non_negative", sql`${t.minAmountCents} >= 0`),
  ],
);

/* ────────────────────── catalog ──────────────────────────── */

export const shows = pgTable(
  "shows",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => properties.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    kind: venueKindEnum("kind").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    capacity: integer("capacity").notNull(),
    remaining: integer("remaining").notNull(),
    priceCents: integer("price_cents").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("shows_property_slug_uq").on(t.propertyId, t.slug),
    check("shows_remaining_range", sql`${t.remaining} >= 0 AND ${t.remaining} <= ${t.capacity}`),
  ],
);

export const perks = pgTable(
  "perks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** NULL = available at every property in the group. */
    propertyId: uuid("property_id").references(() => properties.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    category: earnCategoryEnum("category").notNull(),
    pointCost: integer("point_cost").notNull(),
    active: boolean("active").notNull().default(true),
  },
  (t) => [check("perk_cost_positive", sql`${t.pointCost} > 0`)],
);

/**
 * One row per redeemed perk. The unique `(account_id, perk_id)` pair is the
 * replay guard that the old ledger-key check used to provide, now enforced by
 * the database. `property_id` mirrors the perk's own property (NULL = group-wide)
 * because that is the staff validation scope; the points are booked against the
 * property the member redeemed at, which lives on the ledger row.
 */
export const perkRedemptions = pgTable(
  "perk_redemptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    perkId: uuid("perk_id")
      .notNull()
      .references(() => perks.id, { onDelete: "restrict" }),
    propertyId: uuid("property_id").references(() => properties.id, { onDelete: "set null" }),
    pointCost: integer("point_cost").notNull(),
    status: perkRedemptionStatusEnum("status").notNull().default("ISSUED"),
    tokenExpiresAt: timestamp("token_expires_at", { withTimezone: true }).notNull(),
    redeemedAt: timestamp("redeemed_at", { withTimezone: true }),
    redeemedBy: uuid("redeemed_by").references(() => accounts.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("perk_redemptions_account_perk_uq").on(t.accountId, t.perkId),
    index("perk_redemptions_account_idx").on(t.accountId, t.createdAt),
    check("perk_redemption_cost_positive", sql`${t.pointCost} > 0`),
  ],
);

export const reservations = pgTable(
  "reservations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "restrict" }),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => properties.id, { onDelete: "restrict" }),
    showId: uuid("show_id")
      .notNull()
      .references(() => shows.id, { onDelete: "restrict" }),
    status: reservationStatusEnum("status").notNull().default("CONFIRMED"),
    seats: integer("seats").notNull().default(1),
    amountCents: integer("amount_cents").notNull(),
    /* Frozen earn snapshot: an occupancy edit tomorrow cannot re-price this booking. */
    earnRuleId: uuid("earn_rule_id").references(() => earnRules.id, { onDelete: "set null" }),
    boostBandId: uuid("boost_band_id").references(() => boostBands.id, { onDelete: "set null" }),
    earnMultiplierBps: integer("earn_multiplier_bps").notNull().default(10_000),
    pointsQuoted: integer("points_quoted"),
    pointsEarned: integer("points_earned"),
    qrTokenHash: text("qr_token_hash"),
    checkedInAt: timestamp("checked_in_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("reservations_account_idx").on(t.accountId, t.createdAt),
    index("reservations_show_idx").on(t.showId),
    check("reservation_amount_non_negative", sql`${t.amountCents} >= 0`),
  ],
);

/* ───────────────────── play limits ───────────────────────── */

/**
 * Group-wide by design. Never add property_id: a cap hit or self-lock at one
 * casino must block top-ups at every casino.
 */
export const playLimits = pgTable(
  "play_limits",
  {
    accountId: uuid("account_id")
      .primaryKey()
      .references(() => accounts.id, { onDelete: "cascade" }),
    dailyCapCents: integer("daily_cap_cents"),
    spentTodayCents: integer("spent_today_cents").notNull().default(0),
    sessionLimitMinutes: integer("session_limit_minutes"),
    locked: boolean("locked").notNull().default(false),
    lockedAt: timestamp("locked_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("limits_cap_non_negative", sql`${t.dailyCapCents} IS NULL OR ${t.dailyCapCents} >= 0`),
    check("limits_spent_non_negative", sql`${t.spentTodayCents} >= 0`),
  ],
);

/* ───────────────── reliability plumbing ──────────────────── */

export const idempotencyKeys = pgTable(
  "idempotency_keys",
  {
    key: text("key").primaryKey(),
    accountId: uuid("account_id").references(() => accounts.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull(),
    requestHash: text("request_hash").notNull(),
    response: jsonb("response").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
);

export const outbox = pgTable(
  "outbox",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    aggregateType: text("aggregate_type").notNull(),
    aggregateId: text("aggregate_id").notNull(),
    eventType: text("event_type").notNull(),
    payload: jsonb("payload").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    publishedAt: timestamp("published_at", { withTimezone: true }),
  },
  (t) => [index("outbox_pending_idx").on(t.createdAt)],
);

export const processedEvents = pgTable("processed_events", {
  eventId: text("event_id").primaryKey(),
  consumer: text("consumer").notNull(),
  processedAt: timestamp("processed_at", { withTimezone: true }).notNull().defaultNow(),
});

/* ───────────────────── inferred types ────────────────────── */

export type Property = typeof properties.$inferSelect;
export type Account = typeof accounts.$inferSelect;
export type LoyaltyTier = typeof loyaltyTiers.$inferSelect;
export type LoyaltyWallet = typeof loyaltyWallets.$inferSelect;
export type LedgerEntry = typeof loyaltyLedger.$inferSelect;
export type WalletTopup = typeof walletTopups.$inferSelect;
export type WalletCashEntry = typeof walletCashEntries.$inferSelect;
export type EarnRuleRow = typeof earnRules.$inferSelect;
export type BoostBandRow = typeof boostBands.$inferSelect;
export type EarnThresholdRow = typeof earnThresholds.$inferSelect;
export type Show = typeof shows.$inferSelect;
export type Reservation = typeof reservations.$inferSelect;
export type PlayLimit = typeof playLimits.$inferSelect;
export type PerkRedemption = typeof perkRedemptions.$inferSelect;
