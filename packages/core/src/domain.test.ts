import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  InsufficientPointsError,
  cancelReservation,
  checkInReservation,
  createDb,
  createReservation,
  debitWallet,
  getLimits,
  getWallet,
  recordSpend,
  schema,
  topUpCheck,
} from "./index.js";

const { sql, db } = createDb();
const suffix = randomUUID().slice(0, 8);
let groupId = "";
let propertyId = "";
let accountId = "";
let showId = "";
let diningShowId = "";

beforeAll(async () => {
  const [group] = await db
    .insert(schema.resortGroups)
    .values({ name: `P2 Group ${suffix}` })
    .returning();
  if (!group) throw new Error("group insert failed");
  groupId = group.id;

  const [property] = await db
    .insert(schema.properties)
    .values({ groupId, slug: `p2-${suffix}`, name: "P2 Property" })
    .returning();
  if (!property) throw new Error("property insert failed");
  propertyId = property.id;

  await db.insert(schema.propertyMetrics).values({ propertyId, occupancyPct: 32, source: "PMS" });

  const [account] = await db
    .insert(schema.accounts)
    .values({
      groupId,
      email: `p2-${suffix}@demo.resort`,
      displayName: "P2 Guest",
      passwordHash: "scrypt$deadbeef$deadbeef",
      role: "GUEST",
    })
    .returning();
  if (!account) throw new Error("account insert failed");
  accountId = account.id;

  await db.insert(schema.loyaltyWallets).values({
    accountId,
    points: 5_000,
    tierCredits: 30_000,
    tier: "GOLD",
    // Bookings debit stored value; seed enough for the four reservations below.
    cashBalanceCents: 100_000,
  });

  const validFrom = new Date("2026-01-01T00:00:00Z");
  await db.insert(schema.earnRules).values([
    {
      propertyId,
      category: "SHOW",
      baseRateBps: 50,
      tierBonus: { GOLD: 25 },
      validFrom,
    },
    {
      propertyId,
      category: "DINING",
      baseRateBps: 100,
      tierBonus: { GOLD: 25 },
      validFrom,
    },
  ]);
  await db.insert(schema.boostBands).values({
    propertyId,
    occupancyBelowPct: 35,
    multiplierBps: 30_000,
    validFrom,
  });
  await db.insert(schema.earnThresholds).values({
    propertyId,
    category: "SHOW",
    minAmountCents: 50_000,
    bonusPoints: 250,
    validFrom,
  });

  const [show] = await db
    .insert(schema.shows)
    .values({
      propertyId,
      slug: `p2-show-${suffix}`,
      title: "P2 Show",
      kind: "SHOW",
      startsAt: new Date(Date.now() + 86_400_000),
      capacity: 50,
      remaining: 50,
      priceCents: 12_000,
    })
    .returning();
  if (!show) throw new Error("show insert failed");
  showId = show.id;

  const [dining] = await db
    .insert(schema.shows)
    .values({
      propertyId,
      slug: `p2-dining-${suffix}`,
      title: "P2 Dining",
      kind: "DINING",
      startsAt: new Date(Date.now() + 86_400_000),
      capacity: 20,
      remaining: 20,
      priceCents: 10_000,
    })
    .returning();
  if (!dining) throw new Error("dining show insert failed");
  diningShowId = dining.id;

  await db.insert(schema.playLimits).values({
    accountId,
    dailyCapCents: 10_000,
    spentTodayCents: 0,
  });
});

afterAll(async () => {
  await db.delete(schema.reservations).where(eq(schema.reservations.accountId, accountId));
  await db.delete(schema.loyaltyLedger).where(eq(schema.loyaltyLedger.accountId, accountId));
  await db.delete(schema.loyaltyWallets).where(eq(schema.loyaltyWallets.accountId, accountId));
  await db.delete(schema.playLimits).where(eq(schema.playLimits.accountId, accountId));
  await db.delete(schema.accounts).where(eq(schema.accounts.id, accountId));
  await db.delete(schema.shows).where(eq(schema.shows.id, showId));
  await db.delete(schema.shows).where(eq(schema.shows.id, diningShowId));
  await db.delete(schema.properties).where(eq(schema.properties.id, propertyId));
  await db.delete(schema.resortGroups).where(eq(schema.resortGroups.id, groupId));
  await sql.end();
});

describe("booking + earn commit", () => {
  it("freezes the 3x quote at booking and decrements inventory", async () => {
    const { reservation, quote } = await createReservation(db, {
      accountId,
      showId,
      seats: 2,
    });

    // $240 at 0.5 pt/$ = 120 base, +60 tier, x3 = 540.
    expect(quote.totalPoints).toBe(540);
    expect(quote.multiplierBps).toBe(30_000);
    expect(reservation.pointsQuoted).toBe(540);
    expect(reservation.earnMultiplierBps).toBe(30_000);

    const [show] = await db.select().from(schema.shows).where(eq(schema.shows.id, showId));
    expect(show?.remaining).toBe(48);
  });

  it("quotes a dining venue at the DINING rate, not the SHOW rate", async () => {
    const { quote } = await createReservation(db, {
      accountId,
      showId: diningShowId,
      seats: 1,
    });
    // $100 at 1 pt/$ + 0.25 Gold tier = 125, x3 = 375. SHOW rate would be 225.
    expect(quote.totalPoints).toBe(375);
  });

  it("credits exactly the frozen quote at check-in, once", async () => {
    const { reservation } = await createReservation(db, { accountId, showId, seats: 1 });
    const first = await checkInReservation(db, reservation.id);
    expect(first.credited).toBe(270); // $120 -> 60 base + 30 tier, x3

    const second = await checkInReservation(db, reservation.id);
    expect(second.alreadyCheckedIn).toBe(true);
    expect(second.credited).toBe(0);

    const wallet = await getWallet(db, accountId);
    expect(wallet?.points).toBe(5_000 + 270);
  });

  it("restores inventory on cancellation", async () => {
    const { reservation } = await createReservation(db, { accountId, showId, seats: 1 });
    const [before] = await db.select().from(schema.shows).where(eq(schema.shows.id, showId));

    const { reservation: cancelled } = await cancelReservation(db, reservation.id);
    expect(cancelled?.status).toBe("CANCELLED");

    const [after] = await db.select().from(schema.shows).where(eq(schema.shows.id, showId));
    expect(after?.remaining).toBe((before?.remaining ?? 0) + 1);
  });

  it("does not refund stored value for a reservation that never debited cash", async () => {
    const before = await getWallet(db, accountId);
    const [legacy] = await db
      .insert(schema.reservations)
      .values({
        accountId,
        propertyId,
        showId,
        status: "CONFIRMED",
        seats: 1,
        amountCents: 12_000,
      })
      .returning();
    if (!legacy) throw new Error("legacy reservation insert failed");

    const { reservation: cancelled } = await cancelReservation(db, legacy.id);
    expect(cancelled?.status).toBe("CANCELLED");

    const after = await getWallet(db, accountId);
    expect(after?.cashBalanceCents).toBe(before?.cashBalanceCents);

    const entries = await db
      .select()
      .from(schema.walletCashEntries)
      .where(eq(schema.walletCashEntries.refId, legacy.id));
    expect(entries).toHaveLength(0);
  });
});

describe("wallet guard", () => {
  it("refuses to debit more points than the balance", async () => {
    const before = await getWallet(db, accountId);
    await expect(
      debitWallet(db, {
        accountId,
        propertyId,
        points: 999_999,
        source: "REFUND",
        idempotencyKey: `p2:overdraft:${suffix}`,
      }),
    ).rejects.toBeInstanceOf(InsufficientPointsError);

    const after = await getWallet(db, accountId);
    expect(after?.points).toBe(before?.points);
  });
});

describe("play limits", () => {
  it("locks automatically when the group-wide cap is crossed", async () => {
    const first = await recordSpend(db, accountId, 6_000);
    expect(first.lockedNow).toBe(false);
    expect((await getLimits(db, accountId))?.locked).toBe(false);

    const second = await recordSpend(db, accountId, 5_000);
    expect(second.lockedNow).toBe(true);
    expect(second.limits.spentTodayCents).toBe(11_000);

    const decision = await topUpCheck(db, accountId);
    expect(decision.allowed).toBe(false);
  });
});
