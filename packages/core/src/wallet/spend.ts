import { and, eq, sql } from "drizzle-orm";

import { InvalidStateError } from "../booking/service.js";
import { loyaltyWallets, walletCashEntries } from "../db/schema.js";
import type { Db, DbOrTx } from "../outbox/write.js";
import { writeOutbox } from "../outbox/write.js";

/** Stored value is real money: a short balance is a typed boundary error. */
export class InsufficientFundsError extends Error {
  readonly code = "insufficient_funds";
  constructor(
    readonly balance: number,
    readonly requested: number,
  ) {
    super(`Not enough stored value: balance ${balance}, requested ${requested}`);
    this.name = "InsufficientFundsError";
  }
}

export type CashMovementInput = {
  accountId: string;
  amountCents: number;
  reason: string;
  refType?: string;
  refId?: string;
  idempotencyKey: string;
};

export type CashMovement = {
  wallet: typeof loyaltyWallets.$inferSelect;
  entry: typeof walletCashEntries.$inferSelect;
  cashBalanceCents: number;
  /** True when the idempotency key had already booked this movement. */
  replayed: boolean;
};

function assertMovement(input: CashMovementInput): void {
  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
    throw new RangeError("amountCents must be a positive integer");
  }
  if (input.reason.trim().length === 0) {
    throw new InvalidStateError("A cash movement needs a reason");
  }
}

async function readWallet(
  exec: DbOrTx,
  accountId: string,
): Promise<typeof loyaltyWallets.$inferSelect> {
  const [wallet] = await exec
    .select()
    .from(loyaltyWallets)
    .where(eq(loyaltyWallets.accountId, accountId));
  if (!wallet) throw new InvalidStateError("Wallet not found");
  return wallet;
}

/**
 * Replays must be the same movement: same account, same direction, same amount.
 * A different body with a reused key is a caller bug, never a silent no-op.
 */
function assertReplayMatches(
  existing: typeof walletCashEntries.$inferSelect,
  input: CashMovementInput,
  entryType: "CREDIT" | "DEBIT",
): void {
  if (
    existing.accountId !== input.accountId ||
    existing.entryType !== entryType ||
    existing.amountCents !== input.amountCents
  ) {
    throw new InvalidStateError(
      "This Idempotency-Key was reused with a different cash movement",
    );
  }
}

/**
 * Debits stored value inside a caller-owned transaction. The balance guard is
 * part of the UPDATE (`cash_balance_cents >= amount`), so two concurrent debits
 * cannot both pass a read-then-write check. The unique `idempotency_key` makes
 * a retried request return the current balance instead of charging twice.
 */
export async function debitCashTx(
  exec: DbOrTx,
  input: CashMovementInput,
): Promise<CashMovement> {
  assertMovement(input);

  const [entry] = await exec
    .insert(walletCashEntries)
    .values({
      accountId: input.accountId,
      entryType: "DEBIT",
      amountCents: input.amountCents,
      reason: input.reason.trim(),
      refType: input.refType,
      refId: input.refId,
      idempotencyKey: input.idempotencyKey,
    })
    .onConflictDoNothing({ target: walletCashEntries.idempotencyKey })
    .returning();

  if (!entry) {
    const [existing] = await exec
      .select()
      .from(walletCashEntries)
      .where(eq(walletCashEntries.idempotencyKey, input.idempotencyKey));
    if (!existing) {
      throw new InvalidStateError("Cash entry conflicted but could not be read back");
    }
    assertReplayMatches(existing, input, "DEBIT");
    const wallet = await readWallet(exec, input.accountId);
    return {
      wallet,
      entry: existing,
      cashBalanceCents: wallet.cashBalanceCents,
      replayed: true,
    };
  }

  const [wallet] = await exec
    .update(loyaltyWallets)
    .set({
      cashBalanceCents: sql`${loyaltyWallets.cashBalanceCents} - ${input.amountCents}`,
      version: sql`${loyaltyWallets.version} + 1`,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(loyaltyWallets.accountId, input.accountId),
        sql`${loyaltyWallets.cashBalanceCents} >= ${input.amountCents}`,
      ),
    )
    .returning();

  if (!wallet) {
    const [current] = await exec
      .select({ cashBalanceCents: loyaltyWallets.cashBalanceCents })
      .from(loyaltyWallets)
      .where(eq(loyaltyWallets.accountId, input.accountId));
    throw new InsufficientFundsError(current?.cashBalanceCents ?? 0, input.amountCents);
  }

  await writeOutbox(exec, {
    aggregateType: "wallet",
    aggregateId: input.accountId,
    eventType: "wallet.spent",
    payload: {
      accountId: input.accountId,
      amountCents: input.amountCents,
      cashBalanceCents: wallet.cashBalanceCents,
      reason: input.reason.trim(),
      refType: input.refType,
      refId: input.refId,
      entryId: entry.id,
    },
  });

  return {
    wallet,
    entry,
    cashBalanceCents: wallet.cashBalanceCents,
    replayed: false,
  };
}

export async function debitCash(db: Db, input: CashMovementInput): Promise<CashMovement> {
  return db.transaction((tx) => debitCashTx(tx, input));
}

/**
 * True when this exact debit was booked (account, amount and key all match).
 * Refunds call this first: a reservation created before stored value existed
 * has no debit to give back, and refunding it would mint money.
 */
export async function cashDebitExists(
  exec: DbOrTx,
  input: { accountId: string; amountCents: number; idempotencyKey: string },
): Promise<boolean> {
  const [entry] = await exec
    .select({ id: walletCashEntries.id })
    .from(walletCashEntries)
    .where(
      and(
        eq(walletCashEntries.idempotencyKey, input.idempotencyKey),
        eq(walletCashEntries.accountId, input.accountId),
        eq(walletCashEntries.entryType, "DEBIT"),
        eq(walletCashEntries.amountCents, input.amountCents),
      ),
    );
  return entry !== undefined;
}

/**
 * Refunds stored value once per key. Cancellations are retried by real clients,
 * so the CREDIT row is inserted first and a replay returns the current balance
 * untouched. Callers must gate this on `cashDebitExists`: only money that was
 * actually taken may be returned.
 */
export async function refundCashTx(
  exec: DbOrTx,
  input: CashMovementInput,
): Promise<CashMovement> {
  assertMovement(input);

  const [entry] = await exec
    .insert(walletCashEntries)
    .values({
      accountId: input.accountId,
      entryType: "CREDIT",
      amountCents: input.amountCents,
      reason: input.reason.trim(),
      refType: input.refType,
      refId: input.refId,
      idempotencyKey: input.idempotencyKey,
    })
    .onConflictDoNothing({ target: walletCashEntries.idempotencyKey })
    .returning();

  if (!entry) {
    const [existing] = await exec
      .select()
      .from(walletCashEntries)
      .where(eq(walletCashEntries.idempotencyKey, input.idempotencyKey));
    if (!existing) {
      throw new InvalidStateError("Cash entry conflicted but could not be read back");
    }
    assertReplayMatches(existing, input, "CREDIT");
    const wallet = await readWallet(exec, input.accountId);
    return {
      wallet,
      entry: existing,
      cashBalanceCents: wallet.cashBalanceCents,
      replayed: true,
    };
  }

  const [wallet] = await exec
    .update(loyaltyWallets)
    .set({
      cashBalanceCents: sql`${loyaltyWallets.cashBalanceCents} + ${input.amountCents}`,
      version: sql`${loyaltyWallets.version} + 1`,
      updatedAt: new Date(),
    })
    .where(eq(loyaltyWallets.accountId, input.accountId))
    .returning();
  if (!wallet) throw new InvalidStateError("Wallet not found");

  await writeOutbox(exec, {
    aggregateType: "wallet",
    aggregateId: input.accountId,
    eventType: "wallet.refunded",
    payload: {
      accountId: input.accountId,
      amountCents: input.amountCents,
      cashBalanceCents: wallet.cashBalanceCents,
      reason: input.reason.trim(),
      refType: input.refType,
      refId: input.refId,
      entryId: entry.id,
    },
  });

  return {
    wallet,
    entry,
    cashBalanceCents: wallet.cashBalanceCents,
    replayed: false,
  };
}

export async function refundCash(db: Db, input: CashMovementInput): Promise<CashMovement> {
  return db.transaction((tx) => refundCashTx(tx, input));
}
