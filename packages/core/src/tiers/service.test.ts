import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { tierForTierCredits } from "@resort/contracts";

import {
  InvalidStateError,
  NotFoundError,
  createDb,
  createTier,
  creditWallet,
  deleteTier,
  listTiersWithCounts,
  schema,
  updateTier,
} from "../index.js";

/**
 * Integration proof for the configurable ladder. Requires the compose stack
 * (`pnpm docker:up`); the gate runs `db:reset` + `db:seed` first.
 */
const { sql, db } = createDb();
const suffix = randomUUID().slice(0, 8);
let groupId = "";
let propertyId = "";
let accountId = "";

async function walletRow() {
  const [wallet] = await db
    .select()
    .from(schema.loyaltyWallets)
    .where(eq(schema.loyaltyWallets.accountId, accountId));
  if (!wallet) throw new Error("wallet missing");
  return wallet;
}

async function tierEvents() {
  return db.select().from(schema.outbox).where(eq(schema.outbox.aggregateId, groupId));
}

beforeAll(async () => {
  const [group] = await db
    .insert(schema.resortGroups)
    .values({ name: `Tier Group ${suffix}` })
    .returning();
  if (!group) throw new Error("group insert failed");
  groupId = group.id;

  const [property] = await db
    .insert(schema.properties)
    .values({ groupId, slug: `tier-${suffix}`, name: "Tier Test Property" })
    .returning();
  if (!property) throw new Error("property insert failed");
  propertyId = property.id;

  const [account] = await db
    .insert(schema.accounts)
    .values({
      groupId,
      email: `tier-${suffix}@demo.resort`,
      displayName: "Tier Guest",
      passwordHash: "scrypt$deadbeef$deadbeef",
      role: "GUEST",
    })
    .returning();
  if (!account) throw new Error("account insert failed");
  accountId = account.id;

  await db.insert(schema.loyaltyTiers).values([
    { groupId, name: "SILVER", minTierCredits: 0 },
    { groupId, name: "GOLD", minTierCredits: 25_000 },
    { groupId, name: "PLATINUM", minTierCredits: 75_000 },
    { groupId, name: "CHAIRMAN", minTierCredits: 200_000 },
  ]);
  await db
    .insert(schema.loyaltyWallets)
    .values({ accountId, tierCredits: 62_000, points: 1_000, tier: "GOLD" });
});

afterAll(async () => {
  await db.delete(schema.outbox).where(eq(schema.outbox.aggregateId, groupId));
  await db.delete(schema.outbox).where(eq(schema.outbox.aggregateId, accountId));
  await db.delete(schema.loyaltyLedger).where(eq(schema.loyaltyLedger.accountId, accountId));
  await db.delete(schema.loyaltyWallets).where(eq(schema.loyaltyWallets.accountId, accountId));
  await db.delete(schema.accounts).where(eq(schema.accounts.id, accountId));
  await db.delete(schema.properties).where(eq(schema.properties.id, propertyId));
  await db.delete(schema.loyaltyTiers).where(eq(schema.loyaltyTiers.groupId, groupId));
  await db.delete(schema.resortGroups).where(eq(schema.resortGroups.id, groupId));
  await sql.end();
});

describe("tierForTierCredits", () => {
  it("keeps the seeded ladder when no config is supplied", () => {
    expect(tierForTierCredits(0)).toBe("SILVER");
    expect(tierForTierCredits(24_999)).toBe("SILVER");
    expect(tierForTierCredits(25_000)).toBe("GOLD");
    expect(tierForTierCredits(74_999)).toBe("GOLD");
    expect(tierForTierCredits(75_000)).toBe("PLATINUM");
    expect(tierForTierCredits(200_000)).toBe("CHAIRMAN");
  });

  it("uses the highest configured threshold at or below the credits", () => {
    const ladder = [
      { name: "BRONZE", minTierCredits: 1_000 },
      { name: "RUBY", minTierCredits: 10_000 },
      { name: "OBSIDIAN", minTierCredits: 50_000 },
    ];

    // Below the lowest rung still holds that rung.
    expect(tierForTierCredits(0, ladder)).toBe("BRONZE");
    expect(tierForTierCredits(9_999, ladder)).toBe("BRONZE");
    expect(tierForTierCredits(10_000, ladder)).toBe("RUBY");
    expect(tierForTierCredits(49_999, ladder)).toBe("RUBY");
    expect(tierForTierCredits(50_000, ladder)).toBe("OBSIDIAN");
    expect(tierForTierCredits(1_000_000, ladder)).toBe("OBSIDIAN");
  });

  it("ignores unusable config rows and falls back to the seed", () => {
    expect(tierForTierCredits(30_000, [{ name: " ", minTierCredits: 0 }])).toBe("GOLD");
    expect(tierForTierCredits(30_000, [])).toBe("GOLD");
  });
});

describe("loyalty tier configuration", () => {
  it("lists the seeded ladder with live member counts", async () => {
    const tiers = await listTiersWithCounts(db, groupId);

    expect(tiers.map((tier) => tier.name)).toEqual(["SILVER", "GOLD", "PLATINUM", "CHAIRMAN"]);
    expect(tiers.find((tier) => tier.name === "GOLD")?.memberCount).toBe(1);
    expect(tiers.find((tier) => tier.name === "SILVER")?.memberCount).toBe(0);
  });

  it("creates a normalised rung and reclassifies every wallet", async () => {
    const created = await createTier(db, {
      groupId,
      name: "  diamond  ",
      minTierCredits: 50_000,
    });

    expect(created.name).toBe("DIAMOND");
    expect(created.minTierCredits).toBe(50_000);
    // 62,000 credits now clears the 50,000 rung.
    expect(created.memberCount).toBe(1);
    expect((await walletRow()).tier).toBe("DIAMOND");

    const events = await tierEvents();
    expect(events).toHaveLength(1);
    expect(events[0]?.eventType).toBe("tier.config_updated");
    expect(events[0]?.aggregateType).toBe("tier");
    expect(events[0]?.payload).toMatchObject({
      groupId,
      tierId: created.id,
      action: "created",
      name: "DIAMOND",
      minTierCredits: 50_000,
      reclassified: 1,
    });
  });

  it("rejects duplicate names and duplicate thresholds", async () => {
    await expect(
      createTier(db, { groupId, name: "diamond", minTierCredits: 90_000 }),
    ).rejects.toBeInstanceOf(InvalidStateError);
    await expect(
      createTier(db, { groupId, name: "Quartz", minTierCredits: 50_000 }),
    ).rejects.toBeInstanceOf(InvalidStateError);
    await expect(
      createTier(db, { groupId, name: "   ", minTierCredits: 120_000 }),
    ).rejects.toBeInstanceOf(InvalidStateError);
    await expect(
      createTier(db, { groupId, name: "Negative", minTierCredits: -1 }),
    ).rejects.toBeInstanceOf(InvalidStateError);
  });

  it("renames and moves a rung, then reclassifies the group", async () => {
    const tiers = await listTiersWithCounts(db, groupId);
    const diamond = tiers.find((tier) => tier.name === "DIAMOND");
    if (!diamond) throw new Error("diamond tier missing");

    const renamed = await updateTier(db, {
      groupId,
      tierId: diamond.id,
      name: "obsidian",
      minTierCredits: 80_000,
    });
    expect(renamed.name).toBe("OBSIDIAN");
    expect(renamed.minTierCredits).toBe(80_000);
    // 62,000 credits no longer clear the moved rung.
    expect((await walletRow()).tier).toBe("GOLD");
    expect(renamed.memberCount).toBe(0);

    const events = await tierEvents();
    expect(events.at(-1)?.payload).toMatchObject({ action: "updated", name: "OBSIDIAN" });
  });

  it("refuses to move the only starting rung off zero", async () => {
    const tiers = await listTiersWithCounts(db, groupId);
    const silver = tiers.find((tier) => tier.minTierCredits === 0);
    if (!silver) throw new Error("silver tier missing");

    await expect(
      updateTier(db, { groupId, tierId: silver.id, minTierCredits: 1_000 }),
    ).rejects.toBeInstanceOf(InvalidStateError);

    const unchanged = await listTiersWithCounts(db, groupId);
    expect(unchanged.find((tier) => tier.id === silver.id)?.minTierCredits).toBe(0);
  });

  it("rejects an unknown tier id", async () => {
    await expect(
      updateTier(db, { groupId, tierId: randomUUID(), name: "Ghost" }),
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(
      deleteTier(db, { groupId, tierId: randomUUID() }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("refuses to delete the only zero-credit starting rung", async () => {
    const tiers = await listTiersWithCounts(db, groupId);
    const silver = tiers.find((tier) => tier.minTierCredits === 0);
    if (!silver) throw new Error("silver tier missing");

    await expect(deleteTier(db, { groupId, tierId: silver.id })).rejects.toBeInstanceOf(
      InvalidStateError,
    );
  });

  it("deletes a rung and leaves the ladder consistent", async () => {
    const tiers = await listTiersWithCounts(db, groupId);
    const obsidian = tiers.find((tier) => tier.name === "OBSIDIAN");
    if (!obsidian) throw new Error("obsidian tier missing");

    await expect(deleteTier(db, { groupId, tierId: obsidian.id })).resolves.toBe(true);

    const remaining = await listTiersWithCounts(db, groupId);
    expect(remaining.map((tier) => tier.name)).toEqual([
      "SILVER",
      "GOLD",
      "PLATINUM",
      "CHAIRMAN",
    ]);
    expect((await walletRow()).tier).toBe("GOLD");
    expect((await tierEvents()).at(-1)?.payload).toMatchObject({
      action: "deleted",
      name: "OBSIDIAN",
    });
  });

  it("refuses to delete the last remaining rung", async () => {
    const [group] = await db
      .insert(schema.resortGroups)
      .values({ name: `Tier Solo ${suffix}` })
      .returning();
    if (!group) throw new Error("group insert failed");

    try {
      const [only] = await db
        .insert(schema.loyaltyTiers)
        .values({ groupId: group.id, name: "ONLY", minTierCredits: 0 })
        .returning();
      if (!only) throw new Error("tier insert failed");

      await expect(
        deleteTier(db, { groupId: group.id, tierId: only.id }),
      ).rejects.toBeInstanceOf(InvalidStateError);
    } finally {
      await db.delete(schema.loyaltyTiers).where(eq(schema.loyaltyTiers.groupId, group.id));
      await db.delete(schema.resortGroups).where(eq(schema.resortGroups.id, group.id));
    }
  });

  it("reclassifies a credited wallet from the group ladder, not the defaults", async () => {
    // JADE is not one of the static contract tiers; only the group knows it.
    await createTier(db, { groupId, name: "jade", minTierCredits: 90_000 });

    const mutation = await creditWallet(db, {
      accountId,
      propertyId,
      points: 500,
      tierCredits: 33_000,
      source: "SHOW",
      idempotencyKey: `tier:credit:${suffix}`,
      reason: "tier sync proof",
    });

    expect(mutation.wallet.tier).toBe("JADE");
    expect(mutation.wallet.tierCredits).toBe(95_000);
    expect((await walletRow()).tier).toBe("JADE");
  });
});
