import { and, desc, eq, gt } from "drizzle-orm";

import type { EarnCategory } from "@resort/contracts";

import { InvalidStateError, NotFoundError } from "../booking/service.js";
import { accounts, perks, perkRedemptions, properties } from "../db/schema.js";
import type { Db, DbOrTx } from "../outbox/write.js";
import { writeOutbox } from "../outbox/write.js";
import { debitWalletTx } from "../wallet/service.js";
import type { WalletMutation } from "../wallet/service.js";

/** A perk voucher is valid for one week from the moment it is issued. */
export const REDEMPTION_TTL_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

export type PerkRedemptionStatus = "ISSUED" | "REDEEMED";

export type PerkRedemptionRow = typeof perkRedemptions.$inferSelect;

export type PerkRow = typeof perks.$inferSelect;

/**
 * Everything a voucher screen or a staff verdict needs, minus the signed token.
 * The token is derived on read from `expiresAt` so it is never persisted and a
 * leaked database row cannot be replayed as a QR payload.
 */
export type PerkVoucherView = {
  id: string;
  accountId: string;
  perkId: string;
  perkName: string;
  description: string;
  category: EarnCategory;
  pointCost: number;
  propertyId: string | null;
  propertyName: string | null;
  memberName: string;
  status: PerkRedemptionStatus;
  expiresAt: Date;
  redeemedAt: Date | null;
  createdAt: Date;
};

export type RedeemPerkInput = {
  accountId: string;
  perkId: string;
  /** Property the points are booked against (leaderboard/analytics scope). */
  propertyId: string;
  idempotencyKey: string;
  now?: Date;
};

export type RedeemPerkResult = {
  perk: PerkRow;
  wallet: WalletMutation["wallet"];
  redemption: PerkRedemptionRow;
};

export type MarkPerkVoucherRedeemedInput = {
  redemptionId: string;
  actorId: string;
  now?: Date;
};

export type MarkPerkVoucherRedeemedResult = {
  voucher: PerkVoucherView;
  alreadyRedeemed: boolean;
};

const voucherSelection = {
  id: perkRedemptions.id,
  accountId: perkRedemptions.accountId,
  perkId: perkRedemptions.perkId,
  pointCost: perkRedemptions.pointCost,
  status: perkRedemptions.status,
  expiresAt: perkRedemptions.tokenExpiresAt,
  redeemedAt: perkRedemptions.redeemedAt,
  createdAt: perkRedemptions.createdAt,
  perkName: perks.name,
  description: perks.description,
  category: perks.category,
  propertyId: perkRedemptions.propertyId,
  propertyName: properties.name,
  memberName: accounts.displayName,
};

type VoucherRow = {
  id: string;
  accountId: string;
  perkId: string;
  pointCost: number;
  status: PerkRedemptionStatus;
  expiresAt: Date;
  redeemedAt: Date | null;
  createdAt: Date;
  perkName: string;
  description: string;
  category: EarnCategory;
  propertyId: string | null;
  propertyName: string | null;
  memberName: string;
};

function toVoucher(row: VoucherRow): PerkVoucherView {
  return {
    id: row.id,
    accountId: row.accountId,
    perkId: row.perkId,
    perkName: row.perkName,
    description: row.description,
    category: row.category,
    pointCost: row.pointCost,
    propertyId: row.propertyId,
    propertyName: row.propertyName,
    memberName: row.memberName,
    status: row.status,
    expiresAt: row.expiresAt,
    redeemedAt: row.redeemedAt,
    createdAt: row.createdAt,
  };
}

/** Reuses the row the redeem path already holds instead of re-joining. */
export function toPerkVoucherView(
  redemption: PerkRedemptionRow,
  perk: PerkRow,
  memberName: string,
  propertyName: string | null,
): PerkVoucherView {
  return {
    id: redemption.id,
    accountId: redemption.accountId,
    perkId: redemption.perkId,
    perkName: perk.name,
    description: perk.description,
    category: perk.category,
    pointCost: redemption.pointCost,
    propertyId: redemption.propertyId,
    propertyName,
    memberName,
    status: redemption.status,
    expiresAt: redemption.tokenExpiresAt,
    redeemedAt: redemption.redeemedAt,
    createdAt: redemption.createdAt,
  };
}

async function readVoucher(exec: DbOrTx, redemptionId: string): Promise<PerkVoucherView | null> {
  const [row] = await exec
    .select(voucherSelection)
    .from(perkRedemptions)
    .innerJoin(perks, eq(perks.id, perkRedemptions.perkId))
    .innerJoin(accounts, eq(accounts.id, perkRedemptions.accountId))
    .leftJoin(properties, eq(properties.id, perkRedemptions.propertyId))
    .where(eq(perkRedemptions.id, redemptionId));
  return row ? toVoucher(row) : null;
}

/**
 * Issuing a voucher, debiting its point cost and announcing it are one
 * transaction: a member can never pay for a voucher that was not written, and
 * a retried request cannot mint a second one — `(account_id, perk_id)` is unique
 * and checked up front.
 */
export async function redeemPerk(db: Db, input: RedeemPerkInput): Promise<RedeemPerkResult> {
  const now = input.now ?? new Date();

  return db.transaction(async (tx) => {
    const [perk] = await tx.select().from(perks).where(eq(perks.id, input.perkId));
    if (!perk) throw new NotFoundError("Perk");
    if (!perk.active) throw new InvalidStateError("This perk is not available");

    const [existing] = await tx
      .select({ id: perkRedemptions.id })
      .from(perkRedemptions)
      .where(
        and(
          eq(perkRedemptions.accountId, input.accountId),
          eq(perkRedemptions.perkId, input.perkId),
        ),
      );
    if (existing) throw new InvalidStateError("This perk has already been redeemed");

    const expiresAt = new Date(now.getTime() + REDEMPTION_TTL_DAYS * DAY_MS);
    const [redemption] = await tx
      .insert(perkRedemptions)
      .values({
        accountId: input.accountId,
        perkId: perk.id,
        // Mirrors the perk scope so staff validation knows where it is valid;
        // the ledger below carries the property the member redeemed at.
        propertyId: perk.propertyId,
        pointCost: perk.pointCost,
        status: "ISSUED",
        tokenExpiresAt: expiresAt,
        createdAt: now,
      })
      .returning();
    if (!redemption) throw new Error("perk redemption insert returned nothing");

    const mutation = await debitWalletTx(tx, {
      accountId: input.accountId,
      propertyId: input.propertyId,
      points: perk.pointCost,
      source: "COMP",
      refType: "perk",
      refId: perk.id,
      idempotencyKey: input.idempotencyKey,
      reason: `perk redemption: ${perk.name}`,
    });

    await writeOutbox(tx, {
      aggregateType: "perk",
      aggregateId: redemption.id,
      eventType: "perk.voucher_issued",
      payload: {
        redemptionId: redemption.id,
        accountId: input.accountId,
        perkId: perk.id,
        perkName: perk.name,
        propertyId: input.propertyId,
        pointCost: perk.pointCost,
        expiresAt: expiresAt.toISOString(),
      },
    });

    return { perk, wallet: mutation.wallet, redemption };
  });
}

export async function listPerkVouchers(db: Db, accountId: string): Promise<PerkVoucherView[]> {
  const rows = await db
    .select(voucherSelection)
    .from(perkRedemptions)
    .innerJoin(perks, eq(perks.id, perkRedemptions.perkId))
    .innerJoin(accounts, eq(accounts.id, perkRedemptions.accountId))
    .leftJoin(properties, eq(properties.id, perkRedemptions.propertyId))
    .where(eq(perkRedemptions.accountId, accountId))
    .orderBy(desc(perkRedemptions.createdAt));
  return rows.map(toVoucher);
}

export async function getPerkVoucher(
  db: Db,
  redemptionId: string,
): Promise<PerkVoucherView | null> {
  return readVoucher(db, redemptionId);
}

/**
 * Staff fulfilment. The `ISSUED` guard and the expiry guard are both part of
 * the UPDATE, so two staff scanners racing the same QR cannot both win. A
 * replay reads the row back and returns `alreadyRedeemed` without a second
 * outbox event.
 */
export async function markPerkVoucherRedeemed(
  db: Db,
  input: MarkPerkVoucherRedeemedInput,
): Promise<MarkPerkVoucherRedeemedResult> {
  const now = input.now ?? new Date();

  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(perkRedemptions)
      .set({ status: "REDEEMED", redeemedAt: now, redeemedBy: input.actorId })
      .where(
        and(
          eq(perkRedemptions.id, input.redemptionId),
          eq(perkRedemptions.status, "ISSUED"),
          gt(perkRedemptions.tokenExpiresAt, now),
        ),
      )
      .returning({ id: perkRedemptions.id });

    if (!updated) {
      const existing = await readVoucher(tx, input.redemptionId);
      if (!existing) throw new NotFoundError("Perk voucher");
      if (existing.status === "REDEEMED") {
        return { voucher: existing, alreadyRedeemed: true };
      }
      throw new InvalidStateError("This perk voucher has expired");
    }

    const voucher = await readVoucher(tx, updated.id);
    if (!voucher) throw new NotFoundError("Perk voucher");

    await writeOutbox(tx, {
      aggregateType: "perk",
      aggregateId: voucher.id,
      eventType: "perk.voucher_redeemed",
      payload: {
        redemptionId: voucher.id,
        accountId: voucher.accountId,
        perkId: voucher.perkId,
        perkName: voucher.perkName,
        propertyId: voucher.propertyId,
        pointCost: voucher.pointCost,
        actorId: input.actorId,
        redeemedAt: now.toISOString(),
      },
    });

    return { voucher, alreadyRedeemed: false };
  });
}
