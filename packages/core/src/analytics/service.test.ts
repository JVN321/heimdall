import { randomUUID } from "node:crypto";

import { eq, inArray } from "drizzle-orm";
import type { Collection, Document } from "mongodb";
import { MongoClient } from "mongodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  createDb,
  createProperty,
  getGroupDashboard,
  getPropertyEarnings,
  listAuditLogs,
  listPropertyReservations,
  loadConfig,
  schema,
} from "../index.js";

/**
 * Read-only analytics over real Postgres. The audit-log tests degrade cleanly
 * when Mongo is absent so this suite never hangs or fails on a stack without it.
 */
const { sql, db } = createDb();
const suffix = randomUUID().replace(/-/g, "").slice(0, 8);

let groupId = "";
let alphaId = "";
let betaId = "";
let gammaId = "";
let guestId = "";
let staffId = "";
let alphaDiningId = "";
const auditEventIds: string[] = [];

/** Best-effort Mongo helper: returns null when Mongo is not reachable. */
async function withMongo<T>(fn: (collection: Collection<Document & { _id: string }>) => Promise<T>): Promise<T | null> {
  const config = loadConfig();
  const client = new MongoClient(config.MONGO_URL, { serverSelectionTimeoutMS: 400 });
  try {
    await client.connect();
    return await fn(client.db(config.MONGO_DB).collection("resort_event_logs"));
  } catch {
    return null;
  } finally {
    await client.close().catch(() => undefined);
  }
}

beforeAll(async () => {
  const [group] = await db
    .insert(schema.resortGroups)
    .values({ name: `Analytics Group ${suffix}` })
    .returning();
  if (!group) throw new Error("group insert failed");
  groupId = group.id;

  const alpha = await createProperty(db, { groupId, name: "Alpha Resort", occupancyPct: 30 });
  const beta = await createProperty(db, { groupId, name: "Beta Resort", occupancyPct: 80 });
  const gamma = await createProperty(db, { groupId, name: "Gamma Resort", occupancyPct: 75 });
  alphaId = alpha.id;
  betaId = beta.id;
  gammaId = gamma.id;

  const [guest] = await db
    .insert(schema.accounts)
    .values({
      groupId,
      email: `analytics-${suffix}@example.test`,
      displayName: "Analytics Guest",
      passwordHash: "scrypt$deadbeef$deadbeef",
      role: "GUEST",
    })
    .returning();
  const [staff] = await db
    .insert(schema.accounts)
    .values({
      groupId,
      propertyId: alphaId,
      email: `staff-${suffix}@example.test`,
      displayName: "Alpha Staff",
      passwordHash: "scrypt$deadbeef$deadbeef",
      role: "STAFF",
    })
    .returning();
  if (!guest || !staff) throw new Error("account insert failed");
  guestId = guest.id;
  staffId = staff.id;

  await db.insert(schema.loyaltyWallets).values([
    { accountId: guestId, points: 0, tierCredits: 0 },
    { accountId: staffId, points: 0, tierCredits: 0 },
  ]);

  const [show] = await db
    .insert(schema.shows)
    .values({
      propertyId: alphaId,
      slug: `alpha-show-${suffix}`,
      title: "Alpha Live Show",
      kind: "SHOW",
      startsAt: new Date(Date.now() + 86_400_000),
      capacity: 100,
      remaining: 100,
      priceCents: 10_000,
    })
    .returning();
  const [dining] = await db
    .insert(schema.shows)
    .values({
      propertyId: alphaId,
      slug: `alpha-dining-${suffix}`,
      title: "Alpha Supper",
      kind: "DINING",
      startsAt: new Date(Date.now() + 2 * 86_400_000),
      capacity: 20,
      remaining: 20,
      priceCents: 20_000,
    })
    .returning();
  const [betaShow] = await db
    .insert(schema.shows)
    .values({
      propertyId: betaId,
      slug: `beta-show-${suffix}`,
      title: "Beta Lounge",
      kind: "TABLE",
      startsAt: new Date(Date.now() + 86_400_000),
      capacity: 30,
      remaining: 30,
      priceCents: 5_000,
    })
    .returning();
  if (!show || !dining || !betaShow) throw new Error("show insert failed");
  alphaDiningId = dining.id;

  const day = 86_400_000;
  await db.insert(schema.reservations).values([
    // Alpha: 3 × $100 checked in + 2 × $200 confirmed = $700 gross, $300 checked-in.
    {
      accountId: guestId,
      propertyId: alphaId,
      showId: show.id,
      status: "CHECKED_IN",
      seats: 3,
      amountCents: 30_000,
      pointsQuoted: 90,
      pointsEarned: 90,
      checkedInAt: new Date(Date.now() - 1 * day),
      createdAt: new Date(Date.now() - 2 * day),
    },
    {
      accountId: guestId,
      propertyId: alphaId,
      showId: dining.id,
      status: "CONFIRMED",
      seats: 2,
      amountCents: 40_000,
      pointsQuoted: 120,
      createdAt: new Date(Date.now() - 1 * day),
    },
    // Beta: 1 × $50 confirmed = $50 gross.
    {
      accountId: guestId,
      propertyId: betaId,
      showId: betaShow.id,
      status: "CONFIRMED",
      seats: 1,
      amountCents: 5_000,
      createdAt: new Date(Date.now() - 1 * day),
    },
  ]);

  await db.insert(schema.loyaltyLedger).values([
    {
      accountId: guestId,
      propertyId: alphaId,
      entryType: "CREDIT",
      source: "SHOW",
      points: 500,
      tierCredits: 500,
      idempotencyKey: `analytics:credit:${suffix}`,
    },
    {
      accountId: guestId,
      propertyId: alphaId,
      entryType: "DEBIT",
      source: "PROMO",
      points: 100,
      idempotencyKey: `analytics:debit:${suffix}`,
    },
    {
      accountId: guestId,
      propertyId: betaId,
      entryType: "CREDIT",
      source: "TABLE",
      points: 50,
      idempotencyKey: `analytics:beta:${suffix}`,
    },
  ]);

  // Outbox rows for the audit-log tests: one scoped to Alpha, one group-level.
  const eventA = randomUUID();
  const eventB = randomUUID();
  auditEventIds.push(eventA, eventB);
  await db.insert(schema.outbox).values([
    {
      id: eventA,
      aggregateType: "reservation",
      aggregateId: randomUUID(),
      eventType: "reservation.created",
      payload: { propertyId: alphaId, groupId, accountId: guestId },
      createdAt: new Date(Date.now() - 60_000),
    },
    {
      id: eventB,
      aggregateType: "property",
      aggregateId: alphaId,
      eventType: "property.updated",
      payload: { propertyId: alphaId, groupId, name: "Alpha Resort" },
      createdAt: new Date(Date.now() - 30_000),
    },
  ]);
});

afterAll(async () => {
  await withMongo(async (collection) => {
    await collection.deleteMany({ _id: { $in: auditEventIds } });
  });
  await db.delete(schema.reservations).where(inArray(schema.reservations.propertyId, [alphaId, betaId]));
  await db.delete(schema.loyaltyLedger).where(inArray(schema.loyaltyLedger.propertyId, [alphaId, betaId]));
  await db.delete(schema.outbox).where(inArray(schema.outbox.id, auditEventIds));
  await db.delete(schema.loyaltyWallets).where(
    inArray(schema.loyaltyWallets.accountId, [guestId, staffId]),
  );
  await db.delete(schema.accounts).where(inArray(schema.accounts.id, [guestId, staffId]));
  await db.delete(schema.shows).where(inArray(schema.shows.propertyId, [alphaId, betaId]));
  await db.delete(schema.properties).where(inArray(schema.properties.id, [alphaId, betaId, gammaId]));
  await db.delete(schema.resortGroups).where(eq(schema.resortGroups.id, groupId));
  await sql.end();
});

describe("getPropertyEarnings", () => {
  it("aggregates revenue, bookings, points, staff and upcoming events for one property", async () => {
    const earnings = await getPropertyEarnings(db, { groupId, propertyId: alphaId });

    expect(earnings.grossRevenueCents).toBe(70_000);
    expect(earnings.checkedInRevenueCents).toBe(30_000);
    expect(earnings.totalBookings).toBe(2);
    expect(earnings.checkedInCount).toBe(1);
    expect(earnings.pointsIssued).toBe(500);
    expect(earnings.pointsRedeemed).toBe(100);
    expect(earnings.activeStaffCount).toBe(1);
    expect(earnings.upcomingEventsCount).toBe(2);
    expect(earnings.occupancyPct).toBe(30);
    expect(earnings.baseCoinsPerDollar).toBe(1);
    expect(earnings.boostMultiplier).toBe(3);
    expect(earnings.effectiveCoinsPerDollar).toBe(3);

    const byKind = Object.fromEntries(earnings.revenueByKind.map((r) => [r.kind, r.revenueCents]));
    expect(byKind).toMatchObject({ SHOW: 30_000, DINING: 40_000, CABANA: 0, TABLE: 0 });
  });

  it("rejects a foreign or unknown property", async () => {
    await expect(
      getPropertyEarnings(db, { groupId, propertyId: randomUUID() }),
    ).rejects.toThrow(/not found/i);
  });
});

describe("getGroupDashboard", () => {
  it("rolls up totals and flags low revenue and low occupancy", async () => {
    const dashboard = await getGroupDashboard(db, { groupId });

    expect(dashboard.totalRevenueCents).toBe(75_000); // 70k + 5k
    expect(dashboard.totalBookings).toBe(3);
    expect(dashboard.totalPointsIssued).toBe(550);
    expect(dashboard.averageRevenueCents).toBe(25_000);

    const alpha = dashboard.properties.find((p) => p.propertyId === alphaId);
    const beta = dashboard.properties.find((p) => p.propertyId === betaId);
    const gamma = dashboard.properties.find((p) => p.propertyId === gammaId);

    // Alpha: healthy revenue but 30% occupancy -> low.
    expect(alpha?.isLowRevenue).toBe(true);
    // Beta: 5k < 0.75 × 25k average -> low.
    expect(beta?.isLowRevenue).toBe(true);
    // Gamma: no revenue but... 0 < 18,750 average -> low too.
    expect(gamma?.isLowRevenue).toBe(true);
    expect(dashboard.properties).toHaveLength(3);
  });
});

describe("listPropertyReservations", () => {
  it("joins guest and venue, optionally filtering by show", async () => {
    const all = await listPropertyReservations(db, { propertyId: alphaId });
    expect(all).toHaveLength(2);
    expect(all[0]).toMatchObject({
      propertyId: alphaId,
      guestDisplayName: "Analytics Guest",
      guestEmail: `analytics-${suffix}@example.test`,
    });
    const titles = all.map((r) => r.showTitle).sort();
    expect(titles).toEqual(["Alpha Live Show", "Alpha Supper"]);

    const diningOnly = await listPropertyReservations(db, {
      propertyId: alphaId,
      showId: alphaDiningId,
    });
    expect(diningOnly).toHaveLength(1);
    expect(diningOnly[0]?.showKind).toBe("DINING");
    expect(diningOnly[0]?.amountCents).toBe(40_000);
  });
});

describe("listAuditLogs", () => {
  it("reads the outbox scoped to one property, newest first, without leaking others", async () => {
    const alphaLogs = await listAuditLogs(db, { groupId, propertyId: alphaId });
    const ids = alphaLogs.map((entry) => entry.id);
    expect(ids).toContain(auditEventIds[0]);
    expect(ids).toContain(auditEventIds[1]);
    expect(alphaLogs.every((entry) => entry.propertyId === alphaId)).toBe(true);

    for (let index = 1; index < alphaLogs.length; index += 1) {
      const previous = alphaLogs[index - 1]?.createdAt.getTime() ?? 0;
      const current = alphaLogs[index]?.createdAt.getTime() ?? 0;
      expect(previous).toBeGreaterThanOrEqual(current);
    }
  });

  it("returns the whole group scope when no property is given", async () => {
    const logs = await listAuditLogs(db, { groupId, limit: 50 });
    const ids = logs.map((entry) => entry.id);
    expect(ids).toContain(auditEventIds[0]);
    expect(ids).toContain(auditEventIds[1]);
  });

  it("honors the limit", async () => {
    const logs = await listAuditLogs(db, { groupId, limit: 1 });
    expect(logs).toHaveLength(1);
  });

  it("merges Mongo event logs with the outbox and dedupes by eventId when Mongo is up", async () => {
    const eventId = randomUUID();
    const mongoOnlyId = randomUUID();
    auditEventIds.push(eventId, mongoOnlyId);

    await db.insert(schema.outbox).values({
      id: eventId,
      aggregateType: "account",
      aggregateId: guestId,
      eventType: "account.deleted",
      payload: { propertyId: alphaId, groupId, accountId: guestId, actorId: staffId },
      createdAt: new Date(Date.now() - 10_000),
    });

    const inserted = await withMongo(async (collection) => {
      // The same event as the outbox row (same eventId) — must be deduped.
      await collection.insertOne({
        _id: eventId,
        type: "account.deleted",
        topic: "domain.account.v1",
        key: guestId,
        payload: { eventId, eventType: "account.deleted", propertyId: alphaId, groupId, accountId: guestId, actorId: staffId },
        createdAt: new Date(),
      });
      // A Mongo-only doc for the same property.
      await collection.insertOne({
        _id: mongoOnlyId,
        type: "account.updated",
        topic: "domain.account.v1",
        key: guestId,
        payload: { eventId: mongoOnlyId, eventType: "account.updated", propertyId: alphaId, groupId, accountId: guestId },
        createdAt: new Date(Date.now() - 5_000),
      });
      return true;
    });
    if (!inserted) return; // Mongo not reachable — outbox-only path already covered above.

    const logs = await listAuditLogs(db, { groupId, propertyId: alphaId, limit: 50 });
    // One row for the shared eventId even though both sources hold it.
    const matches = logs.filter((entry) => entry.id === eventId);
    expect(matches).toHaveLength(1);
    expect(matches[0]?.eventType).toBe("account.deleted");
    expect(matches[0]?.propertyId).toBe(alphaId);
    // The Mongo-only doc surfaces through the merge.
    expect(logs.some((entry) => entry.id === mongoOnlyId)).toBe(true);

    await withMongo(async (collection) => {
      await collection.deleteMany({ _id: { $in: [eventId, mongoOnlyId] } });
    });
    await db.delete(schema.outbox).where(eq(schema.outbox.id, eventId));
  });
});
