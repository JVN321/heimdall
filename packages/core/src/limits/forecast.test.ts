import { randomUUID } from "node:crypto";

import { inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createDb, getPlayForecast, schema } from "../index.js";

/**
 * Integration proof for the play forecast against real Postgres: the rate
 * window, the cap projection, the tier re-derivation and the estimated visits.
 * Requires the compose stack (`pnpm docker:up`).
 */
const { sql, db } = createDb();
const suffix = randomUUID().replace(/-/g, "").slice(0, 8);
const NOW = new Date("2026-12-13T12:00:00.000Z");

let groupId = "";
let propertyId = "";
const accountIds: string[] = [];
let memberId = "";

async function createGuest(
  label: string,
  wallet: { points: number; tierCredits: number },
): Promise<string> {
  const [account] = await db
    .insert(schema.accounts)
    .values({
      groupId,
      email: `forecast-${label}-${suffix}@demo.resort`,
      displayName: `Forecast ${label}`,
      passwordHash: "scrypt$deadbeef$deadbeef",
      role: "GUEST",
    })
    .returning();
  if (!account) throw new Error("account insert failed");
  accountIds.push(account.id);
  await db.insert(schema.loyaltyWallets).values({ accountId: account.id, ...wallet });
  return account.id;
}

async function insertCashEntry(
  accountId: string,
  entry: {
    entryType: "CREDIT" | "DEBIT";
    amountCents: number;
    refType: string;
    createdAt: Date;
    key: string;
  },
): Promise<void> {
  await db.insert(schema.walletCashEntries).values({
    accountId,
    entryType: entry.entryType,
    amountCents: entry.amountCents,
    reason: entry.refType,
    refType: entry.refType,
    idempotencyKey: `forecast:${suffix}:${entry.key}`,
    createdAt: entry.createdAt,
  });
}

async function insertLedger(
  accountId: string,
  entry: {
    entryType: "CREDIT" | "DEBIT";
    source: "GAMING" | "ROOM";
    points: number;
    createdAt: Date;
    key: string;
  },
): Promise<void> {
  await db.insert(schema.loyaltyLedger).values({
    accountId,
    propertyId,
    entryType: entry.entryType,
    source: entry.source,
    points: entry.points,
    createdAt: entry.createdAt,
    idempotencyKey: `forecast:${suffix}:ledger:${entry.key}`,
  });
}

function minutesFrom(base: Date, minutes: number): Date {
  return new Date(base.getTime() + minutes * 60_000);
}

beforeAll(async () => {
  const [group] = await db
    .insert(schema.resortGroups)
    .values({ name: `Forecast Group ${suffix}` })
    .returning();
  if (!group) throw new Error("group insert failed");
  groupId = group.id;

  const [property] = await db
    .insert(schema.properties)
    .values({ groupId, slug: `forecast-${suffix}`, name: "Forecast Resort" })
    .returning();
  if (!property) throw new Error("property insert failed");
  propertyId = property.id;

  await db.insert(schema.loyaltyTiers).values([
    { groupId, name: "SILVER", minTierCredits: 0 },
    { groupId, name: "GOLD", minTierCredits: 25_000 },
    { groupId, name: "PLATINUM", minTierCredits: 75_000 },
    { groupId, name: "CHAIRMAN", minTierCredits: 200_000 },
  ]);

  memberId = await createGuest("pace", { points: 12_400, tierCredits: 62_000 });
  await db.insert(schema.playLimits).values({
    accountId: memberId,
    dailyCapCents: 50_000,
    spentTodayCents: 20_000,
  });

  // Two simulator debits inside the hour plus noise the rate must ignore:
  // an older simulator debit, a booking debit and a top-up credit.
  await insertCashEntry(memberId, {
    entryType: "DEBIT",
    amountCents: 2_000,
    refType: "simulate_spend",
    createdAt: minutesFrom(NOW, -10),
    key: "spend-recent-a",
  });
  await insertCashEntry(memberId, {
    entryType: "DEBIT",
    amountCents: 2_100,
    refType: "simulate_spend",
    createdAt: minutesFrom(NOW, -40),
    key: "spend-recent-b",
  });
  await insertCashEntry(memberId, {
    entryType: "DEBIT",
    amountCents: 1_500,
    refType: "simulate_spend",
    createdAt: minutesFrom(NOW, -120),
    key: "spend-stale",
  });
  await insertCashEntry(memberId, {
    entryType: "DEBIT",
    amountCents: 9_000,
    refType: "reservation",
    createdAt: minutesFrom(NOW, -5),
    key: "booking-debit",
  });
  await insertCashEntry(memberId, {
    entryType: "CREDIT",
    amountCents: 100_000,
    refType: "topup",
    createdAt: minutesFrom(NOW, -5),
    key: "topup-credit",
  });

  // Gaming history on two UTC days (500 + 700), a ROOM credit that the
  // GAMING preference must ignore, a debit and a row outside the 180 days.
  await insertLedger(memberId, {
    entryType: "CREDIT",
    source: "GAMING",
    points: 500,
    createdAt: new Date("2026-12-05T10:00:00.000Z"),
    key: "gaming-a",
  });
  await insertLedger(memberId, {
    entryType: "CREDIT",
    source: "GAMING",
    points: 700,
    createdAt: new Date("2026-12-10T18:00:00.000Z"),
    key: "gaming-b",
  });
  await insertLedger(memberId, {
    entryType: "CREDIT",
    source: "ROOM",
    points: 5_000,
    createdAt: new Date("2026-12-11T09:00:00.000Z"),
    key: "room-a",
  });
  await insertLedger(memberId, {
    entryType: "DEBIT",
    source: "GAMING",
    points: 4_000,
    createdAt: new Date("2026-12-09T09:00:00.000Z"),
    key: "gaming-debit",
  });
  await insertLedger(memberId, {
    entryType: "CREDIT",
    source: "GAMING",
    points: 9_000,
    createdAt: new Date("2026-06-15T12:00:00.000Z"),
    key: "gaming-too-old",
  });
});

afterAll(async () => {
  if (accountIds.length > 0) {
    await db
      .delete(schema.loyaltyLedger)
      .where(inArray(schema.loyaltyLedger.accountId, accountIds));
    await db
      .delete(schema.walletCashEntries)
      .where(inArray(schema.walletCashEntries.accountId, accountIds));
    await db.delete(schema.playLimits).where(inArray(schema.playLimits.accountId, accountIds));
    await db.delete(schema.outbox).where(inArray(schema.outbox.aggregateId, accountIds));
    await db
      .delete(schema.loyaltyWallets)
      .where(inArray(schema.loyaltyWallets.accountId, accountIds));
    await db.delete(schema.accounts).where(inArray(schema.accounts.id, accountIds));
  }
  if (groupId) {
    await db.delete(schema.loyaltyTiers).where(inArray(schema.loyaltyTiers.groupId, [groupId]));
    await db.delete(schema.properties).where(inArray(schema.properties.groupId, [groupId]));
    await db.delete(schema.resortGroups).where(inArray(schema.resortGroups.id, [groupId]));
  }
  await sql.end();
});

describe("getPlayForecast", () => {
  it("projects the cap, the points it adds and the visits to the next tier", async () => {
    const forecast = await getPlayForecast(db, memberId, NOW);

    // Rate: the two simulator debits inside the hour, in paise.
    expect(forecast.spendRateCentsPerHour).toBe(4_100);
    expect(forecast.rateWindowMinutes).toBe(60);
    expect(forecast.spentTodayCents).toBe(20_000);
    expect(forecast.dailyCapCents).toBe(50_000);
    expect(forecast.remainingCents).toBe(30_000);
    expect(forecast.minutesToCap).toBe(440);
    expect(forecast.projectedCapAt?.getTime()).toBe(minutesFrom(NOW, 440).getTime());

    // 30,000 paise left is 300 whole rupees, so 300 points at the cap.
    expect(forecast.additionalPointsAtCap).toBe(300);
    expect(forecast.projectedPoints).toBe(12_700);
    expect(forecast.projectedTier).toBe("GOLD");
    expect(forecast.currentTier).toBe("GOLD");
    expect(forecast.nextTier).toBe("PLATINUM");
    expect(forecast.pointsToNextTier).toBe(13_000);

    // GAMING preference: (500 + 700) over two UTC days, ROOM ignored.
    expect(forecast.averageVisitPoints).toBe(600);
    expect(forecast.estimatedVisitsToNextTier).toBe(22);

    for (const value of Object.values(forecast)) {
      if (typeof value === "number") expect(Number.isFinite(value)).toBe(true);
    }
  });

  it("never invents a projection without a daily cap", async () => {
    const noCapId = await createGuest("no-cap", { points: 1_000, tierCredits: 10_000 });
    const forecast = await getPlayForecast(db, noCapId, NOW);

    expect(forecast.spendRateCentsPerHour).toBe(0);
    expect(forecast.dailyCapCents).toBeNull();
    expect(forecast.remainingCents).toBeNull();
    expect(forecast.minutesToCap).toBeNull();
    expect(forecast.projectedCapAt).toBeNull();
    expect(forecast.additionalPointsAtCap).toBeNull();
    expect(forecast.projectedPoints).toBeNull();
    expect(forecast.projectedTier).toBeNull();
    expect(forecast.currentTier).toBe("SILVER");
    expect(forecast.nextTier).toBe("GOLD");
    expect(forecast.pointsToNextTier).toBe(15_000);
    expect(forecast.averageVisitPoints).toBe(0);
    expect(forecast.estimatedVisitsToNextTier).toBeNull();
  });

  it("leaves the clock null when there is no recorded rate", async () => {
    const noRateId = await createGuest("no-rate", { points: 0, tierCredits: 0 });
    await db.insert(schema.playLimits).values({
      accountId: noRateId,
      dailyCapCents: 50_000,
      spentTodayCents: 20_000,
    });

    const forecast = await getPlayForecast(db, noRateId, NOW);

    expect(forecast.spendRateCentsPerHour).toBe(0);
    expect(forecast.minutesToCap).toBeNull();
    expect(forecast.projectedCapAt).toBeNull();
    expect(forecast.remainingCents).toBe(30_000);
    expect(forecast.additionalPointsAtCap).toBe(300);
    expect(forecast.projectedPoints).toBe(300);
    // The cap amount is known even without a pace, but no visit estimate is.
    expect(forecast.projectedTier).toBe("SILVER");
    expect(forecast.averageVisitPoints).toBe(0);
    expect(forecast.estimatedVisitsToNextTier).toBeNull();
  });

  it("reports zero minutes and no projected arrival once locked", async () => {
    const lockedId = await createGuest("locked", { points: 12_400, tierCredits: 62_000 });
    await db.insert(schema.playLimits).values({
      accountId: lockedId,
      dailyCapCents: 50_000,
      spentTodayCents: 10_000,
      locked: true,
      lockedAt: NOW,
    });

    const forecast = await getPlayForecast(db, lockedId, NOW);

    expect(forecast.minutesToCap).toBe(0);
    expect(forecast.projectedCapAt).toBeNull();
    expect(forecast.remainingCents).toBe(40_000);
    expect(forecast.additionalPointsAtCap).toBe(400);
    expect(forecast.projectedPoints).toBe(12_800);
    expect(forecast.currentTier).toBe("GOLD");
    for (const value of Object.values(forecast)) {
      if (typeof value === "number") expect(Number.isFinite(value)).toBe(true);
    }
  });

  it("has no next rung or visit estimate at the top tier", async () => {
    const topId = await createGuest("top", { points: 50_000, tierCredits: 250_000 });
    await db.insert(schema.playLimits).values({
      accountId: topId,
      dailyCapCents: 50_000,
      spentTodayCents: 0,
    });
    await insertLedger(topId, {
      entryType: "CREDIT",
      source: "GAMING",
      points: 1_000,
      createdAt: new Date("2026-12-08T10:00:00.000Z"),
      key: "top-gaming",
    });

    const forecast = await getPlayForecast(db, topId, NOW);

    expect(forecast.currentTier).toBe("CHAIRMAN");
    expect(forecast.nextTier).toBeNull();
    expect(forecast.pointsToNextTier).toBe(0);
    expect(forecast.averageVisitPoints).toBe(1_000);
    expect(forecast.estimatedVisitsToNextTier).toBeNull();
    expect(forecast.projectedTier).toBe("CHAIRMAN");
  });

  it("returns zero average points without ledger history", async () => {
    const freshId = await createGuest("fresh", { points: 0, tierCredits: 0 });
    const forecast = await getPlayForecast(db, freshId, NOW);

    expect(forecast.averageVisitPoints).toBe(0);
    expect(forecast.estimatedVisitsToNextTier).toBeNull();
    expect(forecast.currentTier).toBe("SILVER");
    expect(forecast.pointsToNextTier).toBe(25_000);
    expect(forecast.spendRateCentsPerHour).toBe(0);
    expect(forecast.minutesToCap).toBeNull();
    expect(forecast.additionalPointsAtCap).toBeNull();
    expect(forecast.projectedCapAt).toBeNull();
  });
});
