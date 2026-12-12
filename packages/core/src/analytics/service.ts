import { and, eq, gt, inArray, sql } from "drizzle-orm";
import type { Document } from "mongodb";
import { MongoClient } from "mongodb";

import { NotFoundError } from "../booking/service.js";
import { loadConfig } from "../config.js";
import {
  accounts,
  loyaltyLedger,
  outbox,
  properties,
  reservations,
  shows,
} from "../db/schema.js";
import type { Db } from "../outbox/write.js";
import {
  listPropertiesWithRates,
  readPropertyWithRates,
} from "../property/service.js";
import type { PropertyWithRates } from "../property/service.js";

/**
 * Read-only analytics over the real Postgres state plus the Mongo audit log.
 * Everything here is computed from live rows — no cached aggregates to drift.
 */

const REVENUE_STATUSES = ["CONFIRMED", "CHECKED_IN"] as const;
const REVENUE_KINDS = ["SHOW", "DINING", "CABANA", "TABLE"] as const;

export type RevenueByKind = {
  kind: (typeof REVENUE_KINDS)[number];
  revenueCents: number;
  bookings: number;
};

export type PropertyEarnings = {
  propertyId: string;
  groupId: string;
  slug: string;
  name: string;
  currency: string;
  occupancyPct: number | null;
  baseCoinsPerDollar: number;
  boostMultiplier: number;
  effectiveCoinsPerDollar: number;
  grossRevenueCents: number;
  checkedInRevenueCents: number;
  totalBookings: number;
  checkedInCount: number;
  pointsIssued: number;
  pointsRedeemed: number;
  activeStaffCount: number;
  upcomingEventsCount: number;
  revenueByKind: RevenueByKind[];
};

export type PropertyDashboard = {
  propertyId: string;
  slug: string;
  name: string;
  currency: string;
  status: PropertyWithRates["status"];
  offerTitle: string | null;
  occupancyPct: number | null;
  baseCoinsPerDollar: number;
  boostMultiplier: number;
  effectiveCoinsPerDollar: number;
  revenueCents: number;
  totalBookings: number;
  pointsIssued: number;
  activeStaffCount: number;
  isLowRevenue: boolean;
};

export type GroupDashboard = {
  groupId: string;
  totalRevenueCents: number;
  totalBookings: number;
  totalPointsIssued: number;
  averageRevenueCents: number;
  properties: PropertyDashboard[];
};

export type AuditLogEntry = {
  id: string;
  eventType: string;
  aggregateType: string;
  aggregateId: string | null;
  propertyId: string | null;
  actorId: string | null;
  summary: string;
  payload: Record<string, unknown>;
  createdAt: Date;
};

export type PropertyReservation = {
  id: string;
  accountId: string;
  showId: string;
  propertyId: string;
  status: "HELD" | "CONFIRMED" | "CHECKED_IN" | "CANCELLED";
  seats: number;
  amountCents: number;
  pointsQuoted: number | null;
  pointsEarned: number | null;
  checkedInAt: Date | null;
  createdAt: Date;
  guestDisplayName: string;
  guestEmail: string;
  showTitle: string;
  showKind: "SHOW" | "DINING" | "CABANA" | "TABLE";
  showStartsAt: Date;
};

function asInt(value: number | null | undefined): number {
  return value ?? 0;
}

/**
 * One property's live earnings: revenue from confirmed/checked-in bookings,
 * ledger points, staff headcount, upcoming events and revenue by venue kind.
 */
export async function getPropertyEarnings(
  db: Db,
  input: { groupId: string; propertyId: string },
): Promise<PropertyEarnings> {
  const [property] = await db
    .select()
    .from(properties)
    .where(eq(properties.id, input.propertyId));
  if (!property || property.groupId !== input.groupId) throw new NotFoundError("Property");

  const rates = await readPropertyWithRates(db, property.id);
  if (!rates) throw new NotFoundError("Property");

  const [
    revenue,
    checkedIn,
    issued,
    redeemed,
    staff,
    upcoming,
    byKind,
  ] = await Promise.all([
    db
      .select({
        total: sql<number>`coalesce(sum(${reservations.amountCents}), 0)::int`,
        count: sql<number>`count(*)::int`,
      })
      .from(reservations)
      .where(
        and(
          eq(reservations.propertyId, property.id),
          inArray(reservations.status, [...REVENUE_STATUSES]),
        ),
      ),
    db
      .select({
        total: sql<number>`coalesce(sum(${reservations.amountCents}), 0)::int`,
        count: sql<number>`count(*)::int`,
      })
      .from(reservations)
      .where(
        and(
          eq(reservations.propertyId, property.id),
          eq(reservations.status, "CHECKED_IN"),
        ),
      ),
    db
      .select({ total: sql<number>`coalesce(sum(${loyaltyLedger.points}), 0)::int` })
      .from(loyaltyLedger)
      .where(
        and(
          eq(loyaltyLedger.propertyId, property.id),
          eq(loyaltyLedger.entryType, "CREDIT"),
        ),
      ),
    db
      .select({ total: sql<number>`coalesce(sum(${loyaltyLedger.points}), 0)::int` })
      .from(loyaltyLedger)
      .where(
        and(
          eq(loyaltyLedger.propertyId, property.id),
          eq(loyaltyLedger.entryType, "DEBIT"),
        ),
      ),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(accounts)
      .where(
        and(
          eq(accounts.propertyId, property.id),
          eq(accounts.role, "STAFF"),
          eq(accounts.status, "ACTIVE"),
        ),
      ),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(shows)
      .where(and(eq(shows.propertyId, property.id), gt(shows.startsAt, new Date()))),
    db
      .select({
        kind: shows.kind,
        revenueCents: sql<number>`coalesce(sum(${reservations.amountCents}), 0)::int`,
        bookings: sql<number>`count(*)::int`,
      })
      .from(reservations)
      .innerJoin(shows, eq(reservations.showId, shows.id))
      .where(
        and(
          eq(reservations.propertyId, property.id),
          inArray(reservations.status, [...REVENUE_STATUSES]),
        ),
      )
      .groupBy(shows.kind)
      .orderBy(shows.kind),
  ]);

  const byKindMap = new Map(
    byKind.map((row) => [row.kind, { revenueCents: row.revenueCents, bookings: row.bookings }]),
  );
  const revenueByKind: RevenueByKind[] = REVENUE_KINDS.map((kind) => ({
    kind,
    revenueCents: byKindMap.get(kind)?.revenueCents ?? 0,
    bookings: byKindMap.get(kind)?.bookings ?? 0,
  }));

  return {
    propertyId: property.id,
    groupId: property.groupId,
    slug: property.slug,
    name: property.name,
    currency: property.currency,
    occupancyPct: rates.occupancyPct,
    baseCoinsPerDollar: rates.baseCoinsPerDollar,
    boostMultiplier: rates.boostMultiplier,
    effectiveCoinsPerDollar: rates.effectiveCoinsPerDollar,
    grossRevenueCents: asInt(revenue[0]?.total),
    checkedInRevenueCents: asInt(checkedIn[0]?.total),
    totalBookings: asInt(revenue[0]?.count),
    checkedInCount: asInt(checkedIn[0]?.count),
    pointsIssued: asInt(issued[0]?.total),
    pointsRedeemed: asInt(redeemed[0]?.total),
    activeStaffCount: asInt(staff[0]?.count),
    upcomingEventsCount: asInt(upcoming[0]?.count),
    revenueByKind,
  };
}

/**
 * Group-wide rollup. A property is tagged low-revenue when the group has more
 * than one property and it either earns under 75% of the average or sits below
 * 50% occupancy — the two signals an admin boosts with a coins-per-dollar offer.
 */
export async function getGroupDashboard(
  db: Db,
  input: { groupId: string },
): Promise<GroupDashboard> {
  const withRates = await listPropertiesWithRates(db, { groupId: input.groupId });

  const properties = await Promise.all(
    withRates.map(async (property) => {
      const earnings = await getPropertyEarnings(db, {
        groupId: input.groupId,
        propertyId: property.id,
      });
      return {
        propertyId: property.id,
        slug: property.slug,
        name: property.name,
        currency: property.currency,
        status: property.status,
        offerTitle: property.offerTitle,
        occupancyPct: property.occupancyPct,
        baseCoinsPerDollar: property.baseCoinsPerDollar,
        boostMultiplier: property.boostMultiplier,
        effectiveCoinsPerDollar: property.effectiveCoinsPerDollar,
        revenueCents: earnings.grossRevenueCents,
        totalBookings: earnings.totalBookings,
        pointsIssued: earnings.pointsIssued,
        activeStaffCount: earnings.activeStaffCount,
        isLowRevenue: false,
      };
    }),
  );

  const totalRevenueCents = properties.reduce((sum, p) => sum + p.revenueCents, 0);
  const totalBookings = properties.reduce((sum, p) => sum + p.totalBookings, 0);
  const totalPointsIssued = properties.reduce((sum, p) => sum + p.pointsIssued, 0);
  const averageRevenueCents = properties.length > 0 ? totalRevenueCents / properties.length : 0;

  return {
    groupId: input.groupId,
    totalRevenueCents,
    totalBookings,
    totalPointsIssued,
    averageRevenueCents,
    properties: properties.map((p) => ({
      ...p,
      isLowRevenue:
        properties.length > 1 &&
        (p.revenueCents < averageRevenueCents * 0.75 ||
          (p.occupancyPct !== null && p.occupancyPct < 50)),
    })),
  };
}

const AUDIT_EVENT_TYPES: Record<string, string> = {
  "account.deleted": "Account deleted",
  "account.created": "Account created",
  "account.updated": "Account updated",
  "account.status_changed": "Account status changed",
  "property.created": "Property created",
  "property.updated": "Property updated",
  "property.deleted": "Property deleted",
  "property.offer_updated": "Coins-per-dollar offer updated",
  "show.created": "Venue created",
  "show.updated": "Venue updated",
  "show.deleted": "Venue deleted",
  "reservation.created": "Booking created",
  "reservation.checked_in": "Booking checked in",
  "reservation.cancelled": "Booking cancelled",
  "wallet.credited": "Points credited",
  "wallet.debited": "Points debited",
};

function summarize(eventType: string, payload: Record<string, unknown>): string {
  const label = AUDIT_EVENT_TYPES[eventType];
  if (!label) return eventType;
  const who = typeof payload.displayName === "string" ? payload.displayName : null;
  const what = typeof payload.title === "string" ? payload.title : null;
  if (who && what) return `${label}: ${who} · ${what}`;
  if (what) return `${label}: ${what}`;
  if (who) return `${label}: ${who}`;
  return label;
}

/**
 * Merged audit trail: Mongo `resort_event_logs` when reachable, plus the
 * Postgres outbox (so the log works even before the CDC pipeline delivers).
 * `propertyId` is applied as a strict filter on BOTH sources; without it the
 * scope is the whole group. Deduplicated on eventId, newest first.
 */
export async function listAuditLogs(
  db: Db,
  input: { groupId: string; propertyId?: string | null; limit?: number },
): Promise<AuditLogEntry[]> {
  const limit = input.limit ?? 50;

  // Property scope: the strictest filter, applied to both sources.
  const propertyIds = new Set<string>();
  const groupProperties = await db
    .select({ id: properties.id })
    .from(properties)
    .where(eq(properties.groupId, input.groupId));
  for (const property of groupProperties) propertyIds.add(property.id);
  if (input.propertyId) propertyIds.add(input.propertyId);

  // 1. Postgres outbox — source of truth while workers/CDC lag.
  const pgEntries: AuditLogEntry[] = [];
  const propertyIdList = [...propertyIds];
  const pgFilter = input.propertyId
    ? sql`${outbox.payload}->>'propertyId' = ${input.propertyId}`
    : propertyIdList.length > 0
      ? sql`(
          ${outbox.payload}->>'groupId' = ${input.groupId}
          OR ${outbox.payload}->>'propertyId' IN (${sql.join(
            propertyIdList.map((id) => sql`${id}`),
            sql`, `,
          )})
        )`
      : sql`${outbox.payload}->>'groupId' = ${input.groupId}`;
  const pgRows = await db
    .select()
    .from(outbox)
    .where(pgFilter)
    .orderBy(sql`${outbox.createdAt} desc`)
    .limit(limit * 2);
  for (const row of pgRows) {
    const payload = (row.payload ?? {}) as Record<string, unknown>;
    pgEntries.push({
      id: row.id,
      eventType: row.eventType,
      aggregateType: row.aggregateType,
      aggregateId: row.aggregateId,
      propertyId: typeof payload.propertyId === "string" ? payload.propertyId : null,
      actorId: typeof payload.actorId === "string" ? payload.actorId : null,
      summary: summarize(row.eventType, payload),
      payload,
      createdAt: row.createdAt,
    });
  }

  // 2. Mongo event log — best effort with a short selection timeout so a
  // missing Mongo degrades to the outbox instead of hanging the caller.
  const mongoEntries: AuditLogEntry[] = [];
  const config = loadConfig();
  const client = new MongoClient(config.MONGO_URL, { serverSelectionTimeoutMS: 800 });
  try {
    await client.connect();
    const collection = client.db(config.MONGO_DB).collection("resort_event_logs");
    const filter: Document = input.propertyId
      ? { "payload.propertyId": input.propertyId }
      : {
          $or: [
            { "payload.groupId": input.groupId },
            { "payload.propertyId": { $in: [...propertyIds] } },
          ],
        };
    const docs = await collection
      .find(filter)
      .sort({ createdAt: -1 })
      .limit(limit * 2)
      .toArray();
    for (const doc of docs) {
      const payload = (doc.payload ?? {}) as Record<string, unknown>;
      const eventType =
        typeof doc.type === "string"
          ? doc.type
          : typeof payload.eventType === "string"
            ? payload.eventType
            : "unknown";
      mongoEntries.push({
        id: String(doc._id),
        eventType,
        aggregateType:
          typeof payload.aggregateType === "string"
            ? payload.aggregateType
            : typeof doc.topic === "string"
              ? doc.topic.replace(/^domain\./, "").replace(/\.v\d+$/, "")
              : "unknown",
        aggregateId: typeof payload.aggregateId === "string" ? payload.aggregateId : null,
        propertyId: typeof payload.propertyId === "string" ? payload.propertyId : null,
        actorId: typeof payload.actorId === "string" ? payload.actorId : null,
        summary: summarize(eventType, payload),
        payload,
        createdAt: doc.createdAt instanceof Date ? doc.createdAt : new Date(),
      });
    }
  } catch {
    // Mongo unavailable — the outbox result alone is still correct.
  } finally {
    await client.close().catch(() => undefined);
  }

  // 3. Merge on eventId (outbox.id === Mongo _id), newest first.
  const seen = new Set<string>();
  const merged: AuditLogEntry[] = [];
  for (const entry of [...pgEntries, ...mongoEntries]) {
    if (seen.has(entry.id)) continue;
    seen.add(entry.id);
    merged.push(entry);
  }
  merged.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  return merged.slice(0, limit);
}

/** Reservations for a property (optionally one show) joined with guest + venue. */
export async function listPropertyReservations(
  db: Db,
  input: { propertyId: string; showId?: string },
): Promise<PropertyReservation[]> {
  const filters = [eq(reservations.propertyId, input.propertyId)];
  if (input.showId !== undefined) filters.push(eq(reservations.showId, input.showId));

  const rows = await db
    .select({
      id: reservations.id,
      accountId: reservations.accountId,
      showId: reservations.showId,
      propertyId: reservations.propertyId,
      status: reservations.status,
      seats: reservations.seats,
      amountCents: reservations.amountCents,
      pointsQuoted: reservations.pointsQuoted,
      pointsEarned: reservations.pointsEarned,
      checkedInAt: reservations.checkedInAt,
      createdAt: reservations.createdAt,
      guestDisplayName: accounts.displayName,
      guestEmail: accounts.email,
      showTitle: shows.title,
      showKind: shows.kind,
      showStartsAt: shows.startsAt,
    })
    .from(reservations)
    .innerJoin(shows, eq(reservations.showId, shows.id))
    .innerJoin(accounts, eq(reservations.accountId, accounts.id))
    .where(and(...filters))
    .orderBy(sql`${reservations.createdAt} desc`);

  return rows;
}
