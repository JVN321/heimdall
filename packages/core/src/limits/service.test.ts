import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  InsufficientFundsError,
  NotFoundError,
  createDb,
  getLimits,
  schema,
  simulateSpend,
  unlockMember,
} from "../index.js";

/**
 * Integration proof for the cash-backed spend simulator and staff unlock.
 * Requires the compose stack (`pnpm docker:up`); the gate runs `db:reset` +
 * `db:seed` first.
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

async function cashEntries() {
  return db
    .select()
    .from(schema.walletCashEntries)
    .where(eq(schema.walletCashEntries.accountId, accountId));
}

beforeAll(async () => {
  const [group] = await db
    .insert(schema.resortGroups)
    .values({ name: `Limits Group ${suffix}` })
    .returning();
  if (!group) throw new Error("group insert failed");
  groupId = group.id;

  const [account] = await db
    .insert(schema.accounts)
    .values({
      groupId,
      email: `limits-${suffix}@demo.resort`,
      displayName: "Limits Guest",
      passwordHash: "scrypt$deadbeef$deadbeef",
      role: "GUEST",
    })
    .returning();
  if (!account) throw new Error("account insert failed");
  accountId = account.id;

  await db.insert(schema.loyaltyWallets).values({ accountId, cashBalanceCents: 100_000 });
});

afterAll(async () => {
  await db
    .delete(schema.walletCashEntries)
    .where(eq(schema.walletCashEntries.accountId, accountId));
  await db.delete(schema.playLimits).where(eq(schema.playLimits.accountId, accountId));
  await db.delete(schema.outbox).where(eq(schema.outbox.aggregateId, accountId));
  await db.delete(schema.loyaltyWallets).where(eq(schema.loyaltyWallets.accountId, accountId));
  await db.delete(schema.accounts).where(eq(schema.accounts.id, accountId));
  await db.delete(schema.resortGroups).where(eq(schema.resortGroups.id, groupId));
  await sql.end();
});

describe("simulateSpend", () => {
  const key = `spend:${suffix}:first`;

  it("creates the limits row and debits cash in one transaction", async () => {
    const result = await simulateSpend(db, {
      accountId,
      amountCents: 2_000,
      idempotencyKey: key,
    });

    expect(result.limits.spentTodayCents).toBe(2_000);
    expect(result.limits.locked).toBe(false);
    expect(result.cashBalanceCents).toBe(98_000);
    expect(await walletBalance()).toBe(98_000);
    expect(await cashEntries()).toHaveLength(1);
  });

  it("replays the same key without double-counting spend or cash", async () => {
    const replay = await simulateSpend(db, {
      accountId,
      amountCents: 2_000,
      idempotencyKey: key,
    });

    expect(replay.limits.spentTodayCents).toBe(2_000);
    expect(replay.cashBalanceCents).toBe(98_000);
    expect(await walletBalance()).toBe(98_000);
    expect(await cashEntries()).toHaveLength(1);
  });

  it("counts a new key and debits its amount", async () => {
    const result = await simulateSpend(db, {
      accountId,
      amountCents: 3_000,
      idempotencyKey: `spend:${suffix}:second`,
    });

    expect(result.limits.spentTodayCents).toBe(5_000);
    expect(result.cashBalanceCents).toBe(95_000);
  });

  it("raises insufficient_funds before touching today's spend", async () => {
    const error = await simulateSpend(db, {
      accountId,
      amountCents: 500_000,
      idempotencyKey: `spend:${suffix}:broke`,
    }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(InsufficientFundsError);
    if (!(error instanceof InsufficientFundsError)) throw new Error("unexpected error type");
    expect(error.balance).toBe(95_000);
    expect(error.requested).toBe(500_000);

    const limits = await getLimits(db, accountId);
    expect(limits?.spentTodayCents).toBe(5_000);
    expect(await walletBalance()).toBe(95_000);
  });

  it("locks at the daily cap", async () => {
    await db
      .update(schema.playLimits)
      .set({ dailyCapCents: 5_000 })
      .where(eq(schema.playLimits.accountId, accountId));

    const result = await simulateSpend(db, {
      accountId,
      amountCents: 100,
      idempotencyKey: `spend:${suffix}:lock`,
    });

    expect(result.limits.spentTodayCents).toBe(5_100);
    expect(result.limits.locked).toBe(true);
    expect(result.limits.lockedAt).toBeInstanceOf(Date);
  });
});

describe("unlockMember", () => {
  it("clears the lock and today's spend, then audits who did it", async () => {
    const actorId = randomUUID();
    const limits = await unlockMember(db, { accountId, actorId });

    expect(limits.locked).toBe(false);
    expect(limits.lockedAt).toBeNull();
    expect(limits.spentTodayCents).toBe(0);

    const stored = await getLimits(db, accountId);
    expect(stored?.locked).toBe(false);
    expect(stored?.spentTodayCents).toBe(0);

    const events = await db
      .select()
      .from(schema.outbox)
      .where(eq(schema.outbox.aggregateId, accountId));
    const unlocked = events.find((event) => event.eventType === "limit.unlocked");
    expect(unlocked).toBeDefined();
    expect(unlocked?.payload).toMatchObject({
      accountId,
      actorId,
      resetSpentCents: 5_100,
    });

    // Unlocking never touches stored value (the cap test spent 100).
    expect(await walletBalance()).toBe(94_900);
  });

  it("refuses to unlock a member with no limits row", async () => {
    await expect(
      unlockMember(db, { accountId: randomUUID(), actorId: randomUUID() }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});
