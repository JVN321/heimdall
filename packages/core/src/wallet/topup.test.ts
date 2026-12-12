import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { InvalidStateError, createDb, schema, topUpWallet } from "../index.js";

/**
 * Integration proof for stored-value top-ups. Requires the compose stack
 * (`pnpm docker:up`); the gate runs `db:reset` + `db:seed` first.
 */
const { sql, db } = createDb();
const suffix = randomUUID().slice(0, 8);
let groupId = "";
let accountId = "";

async function walletBalance(): Promise<number> {
  const [wallet] = await db
    .select()
    .from(schema.loyaltyWallets)
    .where(eq(schema.loyaltyWallets.accountId, accountId));
  return wallet?.cashBalanceCents ?? -1;
}

beforeAll(async () => {
  const [group] = await db
    .insert(schema.resortGroups)
    .values({ name: `Topup Group ${suffix}` })
    .returning();
  if (!group) throw new Error("group insert failed");
  groupId = group.id;

  const [account] = await db
    .insert(schema.accounts)
    .values({
      groupId,
      email: `topup-${suffix}@demo.resort`,
      displayName: "Topup Guest",
      passwordHash: "scrypt$deadbeef$deadbeef",
      role: "GUEST",
    })
    .returning();
  if (!account) throw new Error("account insert failed");
  accountId = account.id;

  await db.insert(schema.loyaltyWallets).values({ accountId });
});

afterAll(async () => {
  await db.delete(schema.walletTopups).where(eq(schema.walletTopups.accountId, accountId));
  await db.delete(schema.playLimits).where(eq(schema.playLimits.accountId, accountId));
  await db.delete(schema.outbox).where(eq(schema.outbox.aggregateId, accountId));
  await db.delete(schema.loyaltyWallets).where(eq(schema.loyaltyWallets.accountId, accountId));
  await db.delete(schema.accounts).where(eq(schema.accounts.id, accountId));
  await db.delete(schema.resortGroups).where(eq(schema.resortGroups.id, groupId));
  await sql.end();
});

describe("topUpWallet", () => {
  const key = `topup:${suffix}:credit`;

  it("credits cash and writes one topup plus one outbox row", async () => {
    const result = await topUpWallet(db, { accountId, amountCents: 5_000, idempotencyKey: key });

    expect(result).toEqual({ cashBalanceCents: 5_000, amountCents: 5_000 });
    expect(await walletBalance()).toBe(5_000);

    const topups = await db
      .select()
      .from(schema.walletTopups)
      .where(eq(schema.walletTopups.accountId, accountId));
    expect(topups).toHaveLength(1);
    expect(topups[0]?.amountCents).toBe(5_000);
    expect(topups[0]?.idempotencyKey).toBe(key);

    const events = await db
      .select()
      .from(schema.outbox)
      .where(eq(schema.outbox.aggregateId, accountId));
    expect(events).toHaveLength(1);
    expect(events[0]?.eventType).toBe("wallet.topup");
    expect(events[0]?.aggregateType).toBe("wallet");
    expect(events[0]?.payload).toMatchObject({
      accountId,
      amountCents: 5_000,
      cashBalanceCents: 5_000,
    });
  });

  it("rejects reusing the key with a different amount", async () => {
    await expect(
      topUpWallet(db, { accountId, amountCents: 7_000, idempotencyKey: key }),
    ).rejects.toBeInstanceOf(InvalidStateError);
    expect(await walletBalance()).toBe(5_000);
  });

  it("is replay-safe: the same key inserts no row and credits once", async () => {
    const result = await topUpWallet(db, { accountId, amountCents: 5_000, idempotencyKey: key });

    expect(result).toEqual({ cashBalanceCents: 5_000, amountCents: 5_000 });
    expect(await walletBalance()).toBe(5_000);

    const topups = await db
      .select()
      .from(schema.walletTopups)
      .where(eq(schema.walletTopups.accountId, accountId));
    expect(topups).toHaveLength(1);

    const events = await db
      .select()
      .from(schema.outbox)
      .where(eq(schema.outbox.aggregateId, accountId));
    expect(events).toHaveLength(1);
  });

  it("refuses a top-up while play limits are locked", async () => {
    await db.insert(schema.playLimits).values({ accountId, locked: true });

    await expect(
      topUpWallet(db, {
        accountId,
        amountCents: 1_000,
        idempotencyKey: `topup:${suffix}:locked`,
      }),
    ).rejects.toBeInstanceOf(InvalidStateError);

    expect(await walletBalance()).toBe(5_000);
    const topups = await db
      .select()
      .from(schema.walletTopups)
      .where(eq(schema.walletTopups.accountId, accountId));
    expect(topups).toHaveLength(1);
  });

  it("refuses a top-up once the daily cap is reached", async () => {
    await db
      .update(schema.playLimits)
      .set({ locked: false, dailyCapCents: 1_000, spentTodayCents: 1_000 })
      .where(eq(schema.playLimits.accountId, accountId));

    await expect(
      topUpWallet(db, {
        accountId,
        amountCents: 1_000,
        idempotencyKey: `topup:${suffix}:cap`,
      }),
    ).rejects.toBeInstanceOf(InvalidStateError);

    expect(await walletBalance()).toBe(5_000);
  });

  it("rejects amounts outside 100..500000 cents", async () => {
    for (const amountCents of [0, -100, 500_001]) {
      await expect(
        topUpWallet(db, {
          accountId,
          amountCents,
          idempotencyKey: `topup:${suffix}:invalid:${amountCents}`,
        }),
      ).rejects.toBeInstanceOf(RangeError);
    }

    expect(await walletBalance()).toBe(5_000);
    const topups = await db
      .select()
      .from(schema.walletTopups)
      .where(eq(schema.walletTopups.accountId, accountId));
    expect(topups).toHaveLength(1);
  });
});
