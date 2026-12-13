import { eq, sql } from "drizzle-orm";

import { InvalidStateError } from "../booking/service.js";
import { loyaltyWallets, playLimits, walletCashEntries, walletTopups } from "../db/schema.js";
import type { Db, DbOrTx } from "../outbox/write.js";
import { writeOutbox } from "../outbox/write.js";

/** $1 minimum, $5,000 maximum per top-up. */
export const TOPUP_MIN_CENTS = 100;
export const TOPUP_MAX_CENTS = 500_000;

export type TopUpInput = {
  accountId: string;
  amountCents: number;
  idempotencyKey: string;
};

export type TopUpResult = {
  cashBalanceCents: number;
  amountCents: number;
};

/**
 * Stored-value top-up inside a caller-owned transaction.
 *
 * The wallet row is locked first so concurrent top-ups for one member
 * serialize; the unique `wallet_topups.idempotency_key` is the replay guard.
 * Limits are group-wide, so a lock or a reached daily cap blocks top-ups at
 * every property.
 */
export async function topUpWalletTx(exec: DbOrTx, input: TopUpInput): Promise<TopUpResult> {
  if (
    !Number.isInteger(input.amountCents) ||
    input.amountCents < TOPUP_MIN_CENTS ||
    input.amountCents > TOPUP_MAX_CENTS
  ) {
    throw new RangeError(
      `amountCents must be an integer between ${TOPUP_MIN_CENTS} and ${TOPUP_MAX_CENTS}`,
    );
  }

  // Lock the limits row first: recordSpend updates it directly, so a plain
  // read could let a cap/lock commit land between the check and the credit.
  const [limits] = await exec
    .select()
    .from(playLimits)
    .where(eq(playLimits.accountId, input.accountId))
    .for("update");

  const [wallet] = await exec
    .select()
    .from(loyaltyWallets)
    .where(eq(loyaltyWallets.accountId, input.accountId))
    .for("update");
  if (!wallet) throw new InvalidStateError("Wallet not found");

  if (
    limits &&
    (limits.locked ||
      (limits.dailyCapCents !== null && limits.spentTodayCents >= limits.dailyCapCents))
  ) {
    throw new InvalidStateError("Top-ups are blocked by your play limit");
  }

  const [topup] = await exec
    .insert(walletTopups)
    .values({
      accountId: input.accountId,
      amountCents: input.amountCents,
      idempotencyKey: input.idempotencyKey,
    })
    .onConflictDoNothing({ target: walletTopups.idempotencyKey })
    .returning();

  // Replay: the key already credited cash. Return the wallet untouched, with
  // the amount that was actually booked, never the retried request body.
  if (!topup) {
    const [existing] = await exec
      .select({ amountCents: walletTopups.amountCents })
      .from(walletTopups)
      .where(eq(walletTopups.idempotencyKey, input.idempotencyKey));
    if (existing && existing.amountCents !== input.amountCents) {
      throw new InvalidStateError(
        "This Idempotency-Key was reused with a different top-up amount",
      );
    }
    return {
      cashBalanceCents: wallet.cashBalanceCents,
      amountCents: existing?.amountCents ?? input.amountCents,
    };
  }

  const [updated] = await exec
    .update(loyaltyWallets)
    .set({
      cashBalanceCents: sql`${loyaltyWallets.cashBalanceCents} + ${input.amountCents}`,
      version: sql`${loyaltyWallets.version} + 1`,
      updatedAt: new Date(),
    })
    .where(eq(loyaltyWallets.accountId, input.accountId))
    .returning();
  if (!updated) throw new InvalidStateError("Wallet not found");

  // Complete cash history: the top-up and its stored-value credit share one
  // idempotency key, so the wallet ledger explains every balance change.
  await exec.insert(walletCashEntries).values({
    accountId: input.accountId,
    entryType: "CREDIT",
    amountCents: input.amountCents,
    reason: "stored-value top-up",
    refType: "topup",
    refId: topup.id,
    idempotencyKey: input.idempotencyKey,
  });

  await writeOutbox(exec, {
    aggregateType: "wallet",
    aggregateId: input.accountId,
    eventType: "wallet.topup",
    payload: {
      accountId: input.accountId,
      amountCents: input.amountCents,
      cashBalanceCents: updated.cashBalanceCents,
    },
  });

  return { cashBalanceCents: updated.cashBalanceCents, amountCents: input.amountCents };
}

export async function topUpWallet(db: Db, input: TopUpInput): Promise<TopUpResult> {
  return db.transaction((tx) => topUpWalletTx(tx, input));
}
