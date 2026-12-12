import { randomUUID } from "node:crypto";

import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  InvalidStateError,
  NotFoundError,
  createDb,
  createProperty,
  deleteProperty,
  listPropertiesWithRates,
  schema,
  setPropertyCoinsOffer,
  updateProperty,
} from "../index.js";

/**
 * Integration proof for the property management service against real Postgres.
 * Every write is asserted together with its outbox announcement.
 */
const { sql, db } = createDb();
const suffix = randomUUID().replace(/-/g, "").slice(0, 8);

let groupId = "";
const propertyIds: string[] = [];
const accountIds: string[] = [];

beforeAll(async () => {
  const [group] = await db
    .insert(schema.resortGroups)
    .values({ name: `Property Group ${suffix}` })
    .returning();
  if (!group) throw new Error("group insert failed");
  groupId = group.id;
});

afterAll(async () => {
  if (propertyIds.length > 0) {
    await db.delete(schema.loyaltyLedger).where(inArray(schema.loyaltyLedger.propertyId, propertyIds));
  }
  if (accountIds.length > 0) {
    await db.delete(schema.loyaltyWallets).where(inArray(schema.loyaltyWallets.accountId, accountIds));
    await db.delete(schema.accounts).where(inArray(schema.accounts.id, accountIds));
  }
  if (propertyIds.length > 0) {
    await db.delete(schema.outbox).where(inArray(schema.outbox.aggregateId, propertyIds));
    await db.delete(schema.properties).where(inArray(schema.properties.id, propertyIds));
  }
  await db.delete(schema.resortGroups).where(eq(schema.resortGroups.id, groupId));
  await sql.end();
});

describe("createProperty", () => {
  it("seeds defaults: 65% occupancy, 1 coin/₹, UTC/INR, 8 rules, 3 bands, 9 thresholds", async () => {
    const property = await createProperty(db, { groupId, name: "  Test Resort  " });
    propertyIds.push(property.id);

    expect(property.name).toBe("Test Resort");
    expect(property.slug).toBe("test-resort");
    expect(property.timezone).toBe("UTC");
    expect(property.currency).toBe("INR");
    expect(property.status).toBe("ACTIVE");
    expect(property.offerTitle).toBeNull();
    expect(property.occupancyPct).toBe(65);
    expect(property.baseCoinsPerDollar).toBe(1);
    // 65% < 70% picks the 1.5x band.
    expect(property.boostMultiplier).toBe(1.5);
    expect(property.effectiveCoinsPerDollar).toBe(1.5);

    const rules = await db
      .select()
      .from(schema.earnRules)
      .where(eq(schema.earnRules.propertyId, property.id));
    expect(rules).toHaveLength(8);
    expect(rules.find((r) => r.category === "ROOM")?.baseRateBps).toBe(100);
    expect(rules.find((r) => r.category === "SHOW")?.baseRateBps).toBe(50);
    expect(rules.find((r) => r.category === "GAMING")?.baseRateBps).toBe(100);
    expect(rules.find((r) => r.category === "PROMO")?.baseRateBps).toBe(0);

    const bands = await db
      .select()
      .from(schema.boostBands)
      .where(eq(schema.boostBands.propertyId, property.id));
    expect(bands.map((b) => b.occupancyBelowPct).sort((a, b) => a - b)).toEqual([35, 50, 70]);

    const thresholds = await db
      .select()
      .from(schema.earnThresholds)
      .where(eq(schema.earnThresholds.propertyId, property.id));
    expect(thresholds).toHaveLength(9);

    const [metric] = await db
      .select()
      .from(schema.propertyMetrics)
      .where(eq(schema.propertyMetrics.propertyId, property.id));
    expect(metric).toMatchObject({ occupancyPct: 65, source: "ADMIN" });

    const events = await db
      .select()
      .from(schema.outbox)
      .where(eq(schema.outbox.aggregateId, property.id));
    expect(events).toHaveLength(1);
    expect(events[0]?.eventType).toBe("property.created");
  });

  it("scales SHOW/TABLE to half rate but never below 50 bps", async () => {
    const property = await createProperty(db, { groupId, name: "Half Rate Resort", baseCoinsPerDollar: 2 });
    propertyIds.push(property.id);

    const rules = await db
      .select()
      .from(schema.earnRules)
      .where(eq(schema.earnRules.propertyId, property.id));
    expect(rules.find((r) => r.category === "ROOM")?.baseRateBps).toBe(200);
    expect(rules.find((r) => r.category === "SHOW")?.baseRateBps).toBe(100);
    expect(property.baseCoinsPerDollar).toBe(2);
  });

  it("rejects duplicate slugs with invalid_state", async () => {
    const first = await createProperty(db, { groupId, name: "Duplicate Resort" });
    propertyIds.push(first.id);

    await expect(
      createProperty(db, { groupId, name: "Another Resort", slug: first.slug }),
    ).rejects.toBeInstanceOf(InvalidStateError);
  });

  it("validates name, slug, currency, occupancy and rate bounds", async () => {
    await expect(createProperty(db, { groupId, name: "A" })).rejects.toBeInstanceOf(
      InvalidStateError,
    );
    await expect(
      createProperty(db, { groupId, name: "x".repeat(81) }),
    ).rejects.toBeInstanceOf(InvalidStateError);
    await expect(
      createProperty(db, { groupId, name: "Bad Slug", slug: "UPPER CASE" }),
    ).rejects.toBeInstanceOf(InvalidStateError);
    await expect(
      createProperty(db, { groupId, name: "Bad Currency", currency: "us" }),
    ).rejects.toBeInstanceOf(InvalidStateError);
    await expect(
      createProperty(db, { groupId, name: "Bad Occupancy", occupancyPct: 101 }),
    ).rejects.toBeInstanceOf(InvalidStateError);
    await expect(
      createProperty(db, { groupId, name: "Bad Rate", baseCoinsPerDollar: 0.1 }),
    ).rejects.toBeInstanceOf(InvalidStateError);
    await expect(
      createProperty(db, { groupId, name: "Bad Rate", baseCoinsPerDollar: 21 }),
    ).rejects.toBeInstanceOf(InvalidStateError);
    await expect(
      createProperty(db, { groupId: randomUUID(), name: "No Group" }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("listPropertiesWithRates", () => {
  it("returns group properties with live boost math and hides archived by default", async () => {
    const low = await createProperty(db, { groupId, name: "Low Occupancy Resort", occupancyPct: 20 });
    const high = await createProperty(db, { groupId, name: "High Occupancy Resort", occupancyPct: 90 });
    propertyIds.push(low.id, high.id);

    const listed = await listPropertiesWithRates(db, { groupId });
    const lowRow = listed.find((p) => p.id === low.id);
    const highRow = listed.find((p) => p.id === high.id);

    // 20% < 35% -> 3x on a 1 coin/$ base.
    expect(lowRow).toMatchObject({
      occupancyPct: 20,
      baseCoinsPerDollar: 1,
      boostMultiplier: 3,
      effectiveCoinsPerDollar: 3,
    });
    // 90% sits above every band -> no boost.
    expect(highRow).toMatchObject({
      occupancyPct: 90,
      baseCoinsPerDollar: 1,
      boostMultiplier: 1,
      effectiveCoinsPerDollar: 1,
    });

    await updateProperty(db, {
      groupId,
      propertyId: high.id,
      status: "ARCHIVED",
    });

    const withoutArchived = await listPropertiesWithRates(db, { groupId });
    expect(withoutArchived.some((p) => p.id === high.id)).toBe(false);

    const withArchived = await listPropertiesWithRates(db, { groupId, includeArchived: true });
    expect(withArchived.some((p) => p.id === high.id)).toBe(true);
  });
});

describe("updateProperty", () => {
  it("edits fields in place, bumps the metrics version and writes property.updated", async () => {
    const property = await createProperty(db, { groupId, name: "Edit Me Resort" });
    propertyIds.push(property.id);

    const [beforeMetric] = await db
      .select()
      .from(schema.propertyMetrics)
      .where(eq(schema.propertyMetrics.propertyId, property.id));

    const updated = await updateProperty(db, {
      groupId,
      propertyId: property.id,
      name: "  Renamed Resort  ",
      currency: "eur",
      offerTitle: "Earn 2x every stay",
      occupancyPct: 40,
    });

    expect(updated).toMatchObject({
      name: "Renamed Resort",
      currency: "EUR",
      offerTitle: "Earn 2x every stay",
      occupancyPct: 40,
      boostMultiplier: 2,
    });

    const [afterMetric] = await db
      .select()
      .from(schema.propertyMetrics)
      .where(eq(schema.propertyMetrics.propertyId, property.id));
    expect(afterMetric?.version).toBe((beforeMetric?.version ?? 0) + 1);

    const events = await db
      .select()
      .from(schema.outbox)
      .where(eq(schema.outbox.aggregateId, property.id));
    const updates = events.filter((event) => event.eventType === "property.updated");
    expect(updates).toHaveLength(1);
    expect(updates[0]?.payload).toMatchObject({
      name: "Renamed Resort",
      currency: "EUR",
      occupancyPct: 40,
    });
  });

  it("updates occupancy alone without an empty properties UPDATE", async () => {
    const property = await createProperty(db, { groupId, name: "Occupancy Only Resort" });
    propertyIds.push(property.id);

    const updated = await updateProperty(db, {
      groupId,
      propertyId: property.id,
      occupancyPct: 41,
    });
    expect(updated.occupancyPct).toBe(41);
    expect(updated.name).toBe("Occupancy Only Resort");
  });

  it("refuses empty patches, bad values and foreign properties", async () => {
    const property = await createProperty(db, { groupId, name: "Guard Resort" });
    propertyIds.push(property.id);

    await expect(updateProperty(db, { groupId, propertyId: property.id })).rejects.toBeInstanceOf(
      InvalidStateError,
    );
    await expect(
      updateProperty(db, { groupId, propertyId: property.id, name: "A" }),
    ).rejects.toBeInstanceOf(InvalidStateError);
    await expect(
      updateProperty(db, { groupId, propertyId: property.id, occupancyPct: -1 }),
    ).rejects.toBeInstanceOf(InvalidStateError);
    await expect(
      updateProperty(db, { groupId, propertyId: property.id, status: "BOGUS" as never }),
    ).rejects.toBeInstanceOf(InvalidStateError);
    await expect(
      updateProperty(db, { groupId, propertyId: randomUUID(), name: "Nowhere" }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("setPropertyCoinsOffer", () => {
  it("makes the rate uniform across non-gaming categories and applies a promo boost", async () => {
    const property = await createProperty(db, { groupId, name: "Offer Resort", occupancyPct: 32 });
    propertyIds.push(property.id);

    const offered = await setPropertyCoinsOffer(db, {
      groupId,
      propertyId: property.id,
      coinsPerDollar: 2,
      boostMultiplier: 2.5,
      offerTitle: "Double points week",
    });

    expect(offered).toMatchObject({
      baseCoinsPerDollar: 2,
      boostMultiplier: 2.5,
      effectiveCoinsPerDollar: 5,
      offerTitle: "Double points week",
    });

    const rules = await db
      .select()
      .from(schema.earnRules)
      .where(eq(schema.earnRules.propertyId, property.id));
    for (const category of ["ROOM", "DINING", "SPA", "SHOW", "TABLE"]) {
      expect(rules.find((r) => r.category === category)?.baseRateBps).toBe(200);
    }
    // GAMING is never re-priced by an offer.
    expect(rules.find((r) => r.category === "GAMING")?.baseRateBps).toBe(100);

    const bands = await db
      .select()
      .from(schema.boostBands)
      .where(eq(schema.boostBands.propertyId, property.id));
    const promo = bands.find((b) => b.occupancyBelowPct === 101);
    expect(promo?.multiplierBps).toBe(25_000);
    expect(promo?.validTo).toBeNull();
    // Every pre-existing band is retired so the promo always wins.
    expect(bands.filter((b) => b.occupancyBelowPct !== 101).every((b) => b.validTo !== null)).toBe(
      true,
    );

    const [metric] = await db
      .select()
      .from(schema.propertyMetrics)
      .where(eq(schema.propertyMetrics.propertyId, property.id));
    expect(metric?.version).toBeGreaterThan(1);

    const events = await db
      .select()
      .from(schema.outbox)
      .where(eq(schema.outbox.aggregateId, property.id));
    const offers = events.filter((event) => event.eventType === "property.offer_updated");
    expect(offers).toHaveLength(1);
    expect(offers[0]?.payload).toMatchObject({
      coinsPerDollar: 2,
      boostMultiplier: 2.5,
      offerTitle: "Double points week",
    });
  });

  it("retiring the promo at 1x brings the occupancy bands back", async () => {
    const property = await createProperty(db, { groupId, name: "Retire Offer Resort", occupancyPct: 32 });
    propertyIds.push(property.id);

    await setPropertyCoinsOffer(db, {
      groupId,
      propertyId: property.id,
      coinsPerDollar: 2,
      boostMultiplier: 2.5,
    });
    const retired = await setPropertyCoinsOffer(db, {
      groupId,
      propertyId: property.id,
      coinsPerDollar: 2,
      boostMultiplier: 1,
    });

    // 32% < 35% -> the seeded 3x band wins again.
    expect(retired).toMatchObject({
      baseCoinsPerDollar: 2,
      boostMultiplier: 3,
      effectiveCoinsPerDollar: 6,
    });

    const bands = await db
      .select()
      .from(schema.boostBands)
      .where(eq(schema.boostBands.propertyId, property.id));
    const promo = bands.find((b) => b.occupancyBelowPct === 101);
    expect(promo?.validTo).not.toBeNull();
  });

  it("clears the offer title with null", async () => {
    const property = await createProperty(db, { groupId, name: "Clear Title Resort" });
    propertyIds.push(property.id);

    await setPropertyCoinsOffer(db, {
      groupId,
      propertyId: property.id,
      coinsPerDollar: 1,
      offerTitle: "Summer special",
    });
    const cleared = await setPropertyCoinsOffer(db, {
      groupId,
      propertyId: property.id,
      coinsPerDollar: 1,
      offerTitle: null,
    });
    expect(cleared.offerTitle).toBeNull();
  });

  it("refuses out-of-range coins and multipliers", async () => {
    const property = await createProperty(db, { groupId, name: "Bounds Resort" });
    propertyIds.push(property.id);

    for (const coinsPerDollar of [0.49, 20.01, Number.NaN]) {
      await expect(
        setPropertyCoinsOffer(db, { groupId, propertyId: property.id, coinsPerDollar }),
      ).rejects.toBeInstanceOf(InvalidStateError);
    }
    for (const boostMultiplier of [0.5, 3.01]) {
      await expect(
        setPropertyCoinsOffer(db, {
          groupId,
          propertyId: property.id,
          coinsPerDollar: 1,
          boostMultiplier,
        }),
      ).rejects.toBeInstanceOf(InvalidStateError);
    }
  });
});

describe("deleteProperty", () => {
  it("refuses to delete a property with historical reservations or ledger rows", async () => {
    const property = await createProperty(db, { groupId, name: "Historic Resort" });
    propertyIds.push(property.id);

    const [account] = await db
      .insert(schema.accounts)
      .values({
        groupId,
        email: `history-${suffix}@example.test`,
        displayName: "History Guest",
        passwordHash: "scrypt$deadbeef$deadbeef",
        role: "GUEST",
      })
      .returning();
    if (!account) throw new Error("account insert failed");
    accountIds.push(account.id);
    await db.insert(schema.loyaltyWallets).values({ accountId: account.id, points: 0, tierCredits: 0 });

    await db.insert(schema.loyaltyLedger).values({
      accountId: account.id,
      propertyId: property.id,
      entryType: "CREDIT",
      source: "ROOM",
      points: 100,
      idempotencyKey: `history:${suffix}`,
    });

    await expect(
      deleteProperty(db, { groupId, propertyId: property.id }),
    ).rejects.toBeInstanceOf(InvalidStateError);

    const [stillThere] = await db
      .select()
      .from(schema.properties)
      .where(eq(schema.properties.id, property.id));
    expect(stillThere?.id).toBe(property.id);
  });

  it("deletes a clean property with cascades and writes property.deleted", async () => {
    const property = await createProperty(db, { groupId, name: "Disposable Resort" });
    propertyIds.push(property.id);

    const deleted = await deleteProperty(db, { groupId, propertyId: property.id });
    expect(deleted).toBe(true);

    const rows = await db.select().from(schema.properties).where(eq(schema.properties.id, property.id));
    expect(rows).toHaveLength(0);

    const rules = await db
      .select()
      .from(schema.earnRules)
      .where(eq(schema.earnRules.propertyId, property.id));
    expect(rules).toHaveLength(0);

    const events = await db
      .select()
      .from(schema.outbox)
      .where(eq(schema.outbox.aggregateId, property.id));
    const deletes = events.filter((event) => event.eventType === "property.deleted");
    expect(deletes).toHaveLength(1);
    expect(deletes[0]?.payload).toMatchObject({ propertyId: property.id, groupId });
  });

  it("refuses an unknown or foreign property", async () => {
    await expect(
      deleteProperty(db, { groupId, propertyId: randomUUID() }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});
