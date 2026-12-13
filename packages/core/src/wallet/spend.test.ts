import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  InsufficientFundsError,
  InvalidStateError,
  createDb,
  debitCash,
  refundCash,
  schema,
} from "../index.js";

/**
 * Integration proof for stored-value debits/refunds. Requires the compose stack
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

async function entries() {
  return db
    .select()
    .from(schema.walletCashEntries)
    .where(eq(schema.walletCashEntries.accountId, accountId));
}

async function events() {
  return db.select().from(schema.outbox).where(eq(schema.outbox.aggregateId, accountId));
}

beforeAll(async () => {
  const [group] = await db
    .insert(schema.resortGroups)
    .values({ name: `Cash Group ${suffix}` })
    .returning();
  if (!group) throw new Error("group insert failed");
  groupId = group.id;

  const [account] = await db
    .insert(schema.accounts)
    .values({
      groupId,
      email: `cash-${suffix}@demo.resort`,
      displayName: "Cash Guest",
      passwordHash: "scrypt$deadbeef$deadbeef",
      role: "GUEST",
    })
    .returning();
  if (!account) throw new Error("account insert failed");
  accountId = account.id;

  await db.insert(schema.loyaltyWallets).values({ accountId, cashBalanceCents: 10_000 });
});

afterAll(async () => {
  await db
    .delete(schema.walletCashEntries)
    .where(eq(schema.walletCashEntries.accountId, accountId));
  await db.delete(schema.outbox).where(eq(schema.outbox.aggregateId, accountId));
  await db.delete(schema.loyaltyWallets).where(eq(schema.loyaltyWallets.accountId, accountId));
  await db.delete(schema.accounts).where(eq(schema.accounts.id, accountId));
  await db.delete(schema.resortGroups).where(eq(schema.resortGroups.id, groupId));
  await sql.end();
});

describe("cash debits", () => {
  const key = `cash:${suffix}:debit`;

  it("debits the stored value and writes one ledger row plus one outbox row", async () => {
    const result = await debitCash(db, {
      accountId,
      amountCents: 3_000,
      reason: "Sunset Ragas",
      refType: "reservation",
      refId: "res-1",
      idempotencyKey: key,
    });

    expect(result.replayed).toBe(false);
    expect(result.cashBalanceCents).toBe(7_000);
    expect(result.entry.entryType).toBe("DEBIT");
    expect(await walletBalance()).toBe(7_000);

    const rows = await entries();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      entryType: "DEBIT",
      amountCents: 3_000,
      reason: "Sunset Ragas",
      refType: "reservation",
      refId: "res-1",
      idempotencyKey: key,
    });

    const outbox = await events();
    expect(outbox).toHaveLength(1);
    expect(outbox[0]?.eventType).toBe("wallet.spent");
    expect(outbox[0]?.payload).toMatchObject({
      accountId,
      amountCents: 3_000,
      cashBalanceCents: 7_000,
    });
  });

  it("replays the same key without double-debiting", async () => {
    const replay = await debitCash(db, {
      accountId,
      amountCents: 3_000,
      reason: "Sunset Ragas",
      refType: "reservation",
      refId: "res-1",
      idempotencyKey: key,
    });

    expect(replay.replayed).toBe(true);
    expect(replay.cashBalanceCents).toBe(7_000);
    expect(await walletBalance()).toBe(7_000);
    expect(await entries()).toHaveLength(1);
    expect(await events()).toHaveLength(1);
  });

  it("rejects a reused key with a different amount", async () => {
    await expect(
      debitCash(db, {
        accountId,
        amountCents: 2_000,
        reason: "Sunset Ragas",
        idempotencyKey: key,
      }),
    ).rejects.toBeInstanceOf(InvalidStateError);

    expect(await walletBalance()).toBe(7_000);
    expect(await entries()).toHaveLength(1);
  });

  it("throws InsufficientFundsError with balance and requested, leaving no row", async () => {
    const error = await debitCash(db, {
      accountId,
      amountCents: 8_000,
      reason: "Poolside Cabana",
      idempotencyKey: `cash:${suffix}:broke`,
    }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(InsufficientFundsError);
    if (!(error instanceof InsufficientFundsError)) throw new Error("unexpected error type");
    expect(error.balance).toBe(7_000);
    expect(error.requested).toBe(8_000);
    expect(error.code).toBe("insufficient_funds");

    expect(await walletBalance()).toBe(7_000);
    expect(await entries()).toHaveLength(1);
  });

  it("rejects non-positive amounts", async () => {
    for (const amountCents of [0, -100]) {
      await expect(
        debitCash(db, {
          accountId,
          amountCents,
          reason: "invalid",
          idempotencyKey: `cash:${suffix}:invalid:${amountCents}`,
        }),
      ).rejects.toBeInstanceOf(RangeError);
    }
    expect(await walletBalance()).toBe(7_000);
  });
});

describe("cash refunds", () => {
  const key = `cash:${suffix}:refund`;

  it("credits the stored value once and writes wallet.refunded", async () => {
    const result = await refundCash(db, {
      accountId,
      amountCents: 3_000,
      reason: "reservation cancelled",
      refType: "reservation",
      refId: "res-1",
      idempotencyKey: key,
    });

    expect(result.replayed).toBe(false);
    expect(result.cashBalanceCents).toBe(10_000);
    expect(await walletBalance()).toBe(10_000);

    const rows = await entries();
    expect(rows).toHaveLength(2);
    expect(rows.find((row) => row.entryType === "CREDIT")?.amountCents).toBe(3_000);

    const outbox = await events();
    expect(outbox.at(-1)?.eventType).toBe("wallet.refunded");
  });

  it("replays the refund without double-crediting", async () => {
    const replay = await refundCash(db, {
      accountId,
      amountCents: 3_000,
      reason: "reservation cancelled",
      refType: "reservation",
      refId: "res-1",
      idempotencyKey: key,
    });

    expect(replay.replayed).toBe(true);
    expect(await walletBalance()).toBe(10_000);
    expect(await entries()).toHaveLength(2);
  });
});
