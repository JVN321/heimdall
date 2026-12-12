import { randomUUID } from "node:crypto";
import { eq, sql as sqlOp } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { claimIdempotency, completeIdempotency, createDb, schema } from "../index.js";
/**
 * Integration proof for the P1 invariants. Requires the compose stack
 * (`pnpm docker:up`); the gate runs `db:reset` + `db:seed` first.
 */
const { sql, db } = createDb();
const suffix = randomUUID().slice(0, 8);
let groupId = "";
let propertyId = "";
let accountId = "";

beforeAll(async () => {
  const [group] = await db
    .insert(schema.resortGroups)
    .values({ name: `Test Group ${suffix}` })
    .returning();
  if (!group) throw new Error("group insert failed");
  groupId = group.id;

  const [property] = await db
    .insert(schema.properties)
    .values({ groupId, slug: `test-${suffix}`, name: "Test Property" })
    .returning();
  if (!property) throw new Error("property insert failed");
  propertyId = property.id;

  const [account] = await db
    .insert(schema.accounts)
    .values({
      groupId,
      email: `test-${suffix}@demo.resort`,
      displayName: "Test Guest",
      passwordHash: "scrypt$deadbeef$deadbeef",
      role: "GUEST",
    })
    .returning();
  if (!account) throw new Error("account insert failed");
  accountId = account.id;

  await db.insert(schema.loyaltyWallets).values({ accountId, points: 0, tierCredits: 0 });
});

afterAll(async () => {
  await db.delete(schema.loyaltyLedger).where(eq(schema.loyaltyLedger.accountId, accountId));
  await db.delete(schema.loyaltyWallets).where(eq(schema.loyaltyWallets.accountId, accountId));
  await db.delete(schema.accounts).where(eq(schema.accounts.id, accountId));
  await db.delete(schema.properties).where(eq(schema.properties.id, propertyId));
  await db.delete(schema.resortGroups).where(eq(schema.resortGroups.id, groupId));
  await db.delete(schema.outbox).where(eq(schema.outbox.aggregateId, accountId));
  await sql.end();
});

describe("loyalty invariants", () => {
  it("writes a ledger row and a wallet delta in one transaction", async () => {
    await db.transaction(async (tx) => {
      await tx.insert(schema.loyaltyLedger).values({
        accountId,
        propertyId,
        entryType: "CREDIT",
        source: "ROOM",
        points: 500,
        tierCredits: 4_000,
        multiplierBps: 30_000,
        moneyCents: 50_000,
        idempotencyKey: `test:credit:${suffix}`,
      });
      await tx
        .update(schema.loyaltyWallets)
        .set({
          points: sqlOp`${schema.loyaltyWallets.points} + 500`,
          tierCredits: sqlOp`${schema.loyaltyWallets.tierCredits} + 4000`,
          version: sqlOp`${schema.loyaltyWallets.version} + 1`,
        })
        .where(eq(schema.loyaltyWallets.accountId, accountId));
    });

    const [wallet] = await db
      .select()
      .from(schema.loyaltyWallets)
      .where(eq(schema.loyaltyWallets.accountId, accountId));

    const [sum] = await db
      .execute<{ total: number }>(
        sqlOp`select coalesce(sum(points), 0)::int as total from loyalty_ledger where account_id = ${accountId}`,
      );

    expect(wallet?.points).toBe(500);
    expect(wallet?.tierCredits).toBe(4_000);
    expect(sum?.total).toBe(500);
  });

  it("rejects a replayed idempotency key", async () => {
    const insert = () =>
      db.insert(schema.loyaltyLedger).values({
        accountId,
        propertyId,
        entryType: "CREDIT",
        source: "ROOM",
        points: 100,
        idempotencyKey: `test:replay:${suffix}`,
      });

    await insert();
    await expect(insert()).rejects.toThrow();
  });

  it("refuses a negative wallet balance at the database level", async () => {
    await expect(
      db
        .update(schema.loyaltyWallets)
        .set({ points: -1 })
        .where(eq(schema.loyaltyWallets.accountId, accountId)),
    ).rejects.toThrow();
  });

  it("keeps play limits group-wide (no property_id column)", async () => {
    const rows = await db.execute(
      sqlOp`select column_name from information_schema.columns
            where table_name = 'play_limits' and column_name = 'property_id'`,
    );
    expect(rows.length).toBe(0);
  });

  it("stores an outbox event alongside the write", async () => {
    await db.insert(schema.outbox).values({
      aggregateType: "wallet",
      aggregateId: accountId,
      eventType: "wallet.credited",
      payload: { points: 500, propertyId },
    });

    const rows = await db.select().from(schema.outbox).where(eq(schema.outbox.aggregateId, accountId));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.eventType).toBe("wallet.credited");
  });

  it("detects a duplicate idempotency claim through Drizzle's error cause", async () => {
    const key = `idem:${suffix}`;
    const claim = { key, accountId, endpoint: "test", requestHash: "hash-a" };

    const first = await claimIdempotency(db, claim);
    expect(first.replay).toBeNull();

    await completeIdempotency(db, key, { ok: true });

    const second = await claimIdempotency(db, claim);
    expect(second.replay).toEqual({ ok: true });

    await expect(claimIdempotency(db, { ...claim, requestHash: "hash-b" })).rejects.toThrow(
      /different request body/,
    );
  });
});
