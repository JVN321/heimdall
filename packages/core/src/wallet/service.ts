import { recordWalletCredit, withSpan } from "@resort/observability";
import { eq, sql } from "drizzle-orm";

import type { LedgerSource, Tier } from "@resort/contracts";
import { tierForTierCredits } from "@resort/contracts";

import type { DbOrTx } from "../outbox/write.js";
import { writeOutbox } from "../outbox/write.js";
import { loyaltyLedger, loyaltyWallets } from "../db/schema.js";
import type { Db } from "../outbox/write.js";

export class InsufficientPointsError extends Error {
  readonly code = "insufficient_points";
  constructor(readonly balance: number, readonly requested: number) {
    super(`Not enough points: balance ${balance}, requested ${requested}`);
    this.name = "InsufficientPointsError";
  }
}

export type CreditInput = {
  accountId: string;
  propertyId: string;
  points: number;
  tierCredits?: number;
  source: LedgerSource;
  multiplierBps?: number;
  moneyCents?: number;
  refType?: string;
  refId?: string;
  idempotencyKey: string;
  reason?: string;
};

export type WalletMutation = {
  wallet: typeof loyaltyWallets.$inferSelect;
  entry: typeof loyaltyLedger.$inferSelect;
};

async function syncTier(exec: DbOrTx, accountId: string, tierCredits: number, current: Tier) {
  const next = tierForTierCredits(tierCredits);
  if (next === current) return next;
  await exec.update(loyaltyWallets).set({ tier: next }).where(eq(loyaltyWallets.accountId, accountId));
  return next;
}

/** Credit inside a caller-owned transaction (booking check-in uses this). */
export async function creditWalletTx(
  exec: DbOrTx,
  input: CreditInput,
): Promise<WalletMutation> {
  if (!Number.isInteger(input.points) || input.points <= 0) {
    throw new RangeError("points credited must be a positive integer");
  }

  const [entry] = await exec
    .insert(loyaltyLedger)
    .values({
      accountId: input.accountId,
      propertyId: input.propertyId,
      entryType: "CREDIT",
      source: input.source,
      points: input.points,
      tierCredits: input.tierCredits ?? 0,
      multiplierBps: input.multiplierBps ?? 10_000,
      moneyCents: input.moneyCents,
      refType: input.refType,
      refId: input.refId,
      idempotencyKey: input.idempotencyKey,
    })
    .returning();
  if (!entry) throw new Error("ledger insert returned nothing");

  const [wallet] = await exec
    .update(loyaltyWallets)
    .set({
      points: sql`${loyaltyWallets.points} + ${input.points}`,
      tierCredits: sql`${loyaltyWallets.tierCredits} + ${input.tierCredits ?? 0}`,
      version: sql`${loyaltyWallets.version} + 1`,
      updatedAt: new Date(),
    })
    .where(eq(loyaltyWallets.accountId, input.accountId))
    .returning();
  if (!wallet) throw new Error(`wallet not found for account ${input.accountId}`);

  await syncTier(exec, input.accountId, wallet.tierCredits, wallet.tier);

  await writeOutbox(exec, {
    aggregateType: "wallet",
    aggregateId: input.accountId,
    eventType: "wallet.credited",
    payload: {
      accountId: input.accountId,
      propertyId: input.propertyId,
      points: input.points,
      totalPoints: wallet.points,
      source: input.source,
      multiplierBps: input.multiplierBps ?? 10_000,
      ledgerId: entry.id,
      reason: input.reason,
    },
  });

  return { wallet, entry };
}

export async function creditWallet(db: Db, input: CreditInput): Promise<WalletMutation> {
  return withSpan(
    "wallet.credit",
    {
      "wallet.account_id": input.accountId,
      "wallet.points": input.points,
      "wallet.source": input.source,
    },
    async () => {
      const result = await db.transaction((tx) => creditWalletTx(tx, input));
      recordWalletCredit(input.points, input.source);
      return result;
    },
  );
}

export type DebitInput = Omit<CreditInput, "tierCredits" | "source"> & {
  source: LedgerSource;
  tierCredits?: number;
};

/** Debit with a balance guard enforced by the UPDATE itself (no read-then-write race). */
export async function debitWalletTx(exec: DbOrTx, input: DebitInput): Promise<WalletMutation> {
  if (!Number.isInteger(input.points) || input.points <= 0) {
    throw new RangeError("points debited must be a positive integer");
  }

  const [wallet] = await exec
    .update(loyaltyWallets)
    .set({
      points: sql`${loyaltyWallets.points} - ${input.points}`,
      version: sql`${loyaltyWallets.version} + 1`,
      updatedAt: new Date(),
    })
    .where(
      sql`${loyaltyWallets.accountId} = ${input.accountId} and ${loyaltyWallets.points} >= ${input.points}`,
    )
    .returning();

  if (!wallet) {
    const [current] = await exec
      .select({ points: loyaltyWallets.points })
      .from(loyaltyWallets)
      .where(eq(loyaltyWallets.accountId, input.accountId));
    throw new InsufficientPointsError(current?.points ?? 0, input.points);
  }

  const [entry] = await exec
    .insert(loyaltyLedger)
    .values({
      accountId: input.accountId,
      propertyId: input.propertyId,
      entryType: "DEBIT",
      source: input.source,
      points: input.points,
      tierCredits: 0,
      multiplierBps: input.multiplierBps ?? 10_000,
      moneyCents: input.moneyCents,
      refType: input.refType,
      refId: input.refId,
      idempotencyKey: input.idempotencyKey,
    })
    .returning();
  if (!entry) throw new Error("ledger insert returned nothing");

  await writeOutbox(exec, {
    aggregateType: "wallet",
    aggregateId: input.accountId,
    eventType: "wallet.debited",
    payload: {
      accountId: input.accountId,
      propertyId: input.propertyId,
      points: input.points,
      totalPoints: wallet.points,
      source: input.source,
      ledgerId: entry.id,
      reason: input.reason,
    },
  });

  return { wallet, entry };
}

export async function debitWallet(db: Db, input: DebitInput): Promise<WalletMutation> {
  return db.transaction((tx) => debitWalletTx(tx, input));
}

export async function getWallet(db: Db, accountId: string) {
  const [wallet] = await db.select().from(loyaltyWallets).where(eq(loyaltyWallets.accountId, accountId));
  return wallet ?? null;
}

export async function listLedger(db: Db, accountId: string, limit = 20) {
  return db
    .select()
    .from(loyaltyLedger)
    .where(eq(loyaltyLedger.accountId, accountId))
    .orderBy(sql`${loyaltyLedger.createdAt} desc`)
    .limit(limit);
}
