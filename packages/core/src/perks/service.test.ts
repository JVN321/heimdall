import { randomUUID } from "node:crypto";

import { and, eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { InvalidStateError } from "../booking/service.js";
import { createDb, schema } from "../index.js";
import { creditWallet } from "../wallet/service.js";
import {
  REDEMPTION_TTL_DAYS,
  getPerkVoucher,
  listPerkVouchers,
  markPerkVoucherRedeemed,
  redeemPerk,
} from "./service.js";

/**
 * Integration proof for perk vouchers. Requires the compose stack
 * (`pnpm docker:up`) and the perk migration; every row is created and removed
 * here so the assertions never depend on seeded demo data.
 */
const { db, sql } = createDb();
const suffix = randomUUID().slice(0, 8);
const DAY_MS = 24 * 60 * 60 * 1000;

let groupId = "";
let propertyId = "";
let accountId = "";
let globalPerkId = "";
let propertyPerkId = "";
let expiredPerkId = "";
const redemptionIds: string[] = [];
const actorIds: string[] = [];

async function outboxRows(eventType?: string) {
  const ids = [accountId, ...redemptionIds];
  return db
    .select()
    .from(schema.outbox)
    .where(
      and(
        inArray(schema.outbox.aggregateId, ids),
        eventType === undefined ? undefined : eq(schema.outbox.eventType, eventType),
      ),
    );
}

beforeAll(async () => {
  const [group] = await db
    .insert(schema.resortGroups)
    .values({ name: `Perk Group ${suffix}` })
    .returning();
  if (!group) throw new Error("group insert failed");
  groupId = group.id;

  const [property] = await db
    .insert(schema.properties)
    .values({ groupId, slug: `perk-${suffix}`, name: "Perk Test Property" })
    .returning();
  if (!property) throw new Error("property insert failed");
  propertyId = property.id;

  const [account] = await db
    .insert(schema.accounts)
    .values({
      groupId,
      email: `perk-${suffix}@demo.resort`,
      displayName: "Perk Tester",
      passwordHash: "scrypt$deadbeef$deadbeef",
      role: "GUEST",
    })
    .returning();
  if (!account) throw new Error("account insert failed");
  accountId = account.id;

  await db.insert(schema.loyaltyWallets).values({ accountId, points: 0, tierCredits: 0 });
  await creditWallet(db, {
    accountId,
    propertyId,
    points: 10_000,
    source: "ROOM",
    idempotencyKey: `perk:fund:${suffix}`,
  });

  const perks = await db
    .insert(schema.perks)
    .values([
      {
        propertyId: null,
        name: `Dining Credit ${suffix}`,
        description: "Redeemable at any resort restaurant.",
        category: "DINING" as const,
        pointCost: 3_000,
      },
      {
        propertyId,
        name: `Spa Day ${suffix}`,
        description: "A day at the thermal suite.",
        category: "SPA" as const,
        pointCost: 1_000,
      },
      {
        propertyId: null,
        name: `Expired Credit ${suffix}`,
        description: "Issued in the past.",
        category: "DINING" as const,
        pointCost: 500,
      },
    ])
    .returning();
  const [globalPerk, propertyPerk, expiredPerk] = perks;
  if (!globalPerk || !propertyPerk || !expiredPerk) throw new Error("perk insert failed");
  globalPerkId = globalPerk.id;
  propertyPerkId = propertyPerk.id;
  expiredPerkId = expiredPerk.id;
});

afterAll(async () => {
  await db.delete(schema.perkRedemptions).where(eq(schema.perkRedemptions.accountId, accountId));
  await db.delete(schema.loyaltyLedger).where(eq(schema.loyaltyLedger.accountId, accountId));
  await db.delete(schema.loyaltyWallets).where(eq(schema.loyaltyWallets.accountId, accountId));
  await db
    .delete(schema.outbox)
    .where(inArray(schema.outbox.aggregateId, [accountId, ...redemptionIds]));
  await db.delete(schema.accounts).where(inArray(schema.accounts.id, [accountId, ...actorIds]));
  await db
    .delete(schema.perks)
    .where(inArray(schema.perks.id, [globalPerkId, propertyPerkId, expiredPerkId]));
  await db.delete(schema.properties).where(eq(schema.properties.id, propertyId));
  await db.delete(schema.resortGroups).where(eq(schema.resortGroups.id, groupId));
  await sql.end();
});

describe("perk vouchers", () => {
  it("issues a voucher, debits points and writes perk.voucher_issued in one transaction", async () => {
    const now = new Date("2026-12-13T10:00:00.000Z");
    const result = await redeemPerk(db, {
      accountId,
      perkId: globalPerkId,
      propertyId,
      idempotencyKey: `perk:${globalPerkId}:${accountId}`,
      now,
    });
    redemptionIds.push(result.redemption.id);

    expect(result.perk.id).toBe(globalPerkId);
    expect(result.redemption).toMatchObject({
      accountId,
      perkId: globalPerkId,
      propertyId: null,
      pointCost: 3_000,
      status: "ISSUED",
      redeemedAt: null,
      redeemedBy: null,
    });
    expect(result.redemption.tokenExpiresAt.getTime()).toBe(
      now.getTime() + REDEMPTION_TTL_DAYS * DAY_MS,
    );
    expect(result.wallet.points).toBe(7_000);

    const [debit] = await db
      .select()
      .from(schema.loyaltyLedger)
      .where(eq(schema.loyaltyLedger.idempotencyKey, `perk:${globalPerkId}:${accountId}`));
    expect(debit).toMatchObject({
      accountId,
      propertyId,
      entryType: "DEBIT",
      source: "COMP",
      points: 3_000,
      refType: "perk",
      refId: globalPerkId,
    });

    const issued = await outboxRows("perk.voucher_issued");
    expect(issued).toHaveLength(1);
    expect(issued[0]).toMatchObject({
      aggregateType: "perk",
      aggregateId: result.redemption.id,
      payload: {
        redemptionId: result.redemption.id,
        accountId,
        perkId: globalPerkId,
        perkName: `Dining Credit ${suffix}`,
        propertyId,
        pointCost: 3_000,
        expiresAt: new Date(now.getTime() + REDEMPTION_TTL_DAYS * DAY_MS).toISOString(),
      },
    });

    const vouchers = await listPerkVouchers(db, accountId);
    expect(vouchers).toHaveLength(1);
    expect(vouchers[0]).toMatchObject({
      id: result.redemption.id,
      perkName: `Dining Credit ${suffix}`,
      memberName: "Perk Tester",
      propertyId: null,
      propertyName: null,
      status: "ISSUED",
    });

    const voucher = await getPerkVoucher(db, result.redemption.id);
    expect(voucher?.id).toBe(result.redemption.id);
  });

  it("refuses a second redemption of the same perk", async () => {
    await expect(
      redeemPerk(db, {
        accountId,
        perkId: globalPerkId,
        propertyId,
        idempotencyKey: `perk:${globalPerkId}:${accountId}:again`,
      }),
    ).rejects.toBeInstanceOf(InvalidStateError);

    const rows = await db
      .select()
      .from(schema.perkRedemptions)
      .where(
        and(
          eq(schema.perkRedemptions.accountId, accountId),
          eq(schema.perkRedemptions.perkId, globalPerkId),
        ),
      );
    expect(rows).toHaveLength(1);
    expect(await outboxRows("perk.voucher_issued")).toHaveLength(1);
  });

  it("carries the perk's property onto a property-scoped voucher", async () => {
    const result = await redeemPerk(db, {
      accountId,
      perkId: propertyPerkId,
      propertyId,
      idempotencyKey: `perk:${propertyPerkId}:${accountId}`,
    });
    redemptionIds.push(result.redemption.id);

    expect(result.redemption.propertyId).toBe(propertyId);
    const voucher = await getPerkVoucher(db, result.redemption.id);
    expect(voucher).toMatchObject({
      propertyId,
      propertyName: "Perk Test Property",
      category: "SPA",
    });
  });

  it("validates a voucher once, then reports the replay without a second event", async () => {
    const staffSuffix = randomUUID().slice(0, 8);
    const [actor] = await db
      .insert(schema.accounts)
      .values({
        groupId,
        propertyId,
        email: `perk-staff-${staffSuffix}@demo.resort`,
        displayName: "Perk Staff",
        passwordHash: "scrypt$deadbeef$deadbeef",
        role: "STAFF",
      })
      .returning();
    if (!actor) throw new Error("staff insert failed");
    actorIds.push(actor.id);

    const now = new Date("2026-12-14T10:00:00.000Z");
    const redemptionId = redemptionIds[0];
    if (!redemptionId) throw new Error("no issued redemption to validate");

    const first = await markPerkVoucherRedeemed(db, {
      redemptionId,
      actorId: actor.id,
      now,
    });
    expect(first.alreadyRedeemed).toBe(false);
    expect(first.voucher).toMatchObject({
      id: redemptionId,
      status: "REDEEMED",
      redeemedAt: now,
    });

    const replay = await markPerkVoucherRedeemed(db, {
      redemptionId,
      actorId: actor.id,
      now: new Date(now.getTime() + 60_000),
    });
    expect(replay.alreadyRedeemed).toBe(true);
    expect(replay.voucher.status).toBe("REDEEMED");

    const redeemedEvents = await outboxRows("perk.voucher_redeemed");
    expect(redeemedEvents).toHaveLength(1);
    expect(redeemedEvents[0]).toMatchObject({
      aggregateType: "perk",
      aggregateId: redemptionId,
      payload: {
        redemptionId,
        accountId,
        perkId: globalPerkId,
        actorId: actor.id,
      },
    });
  });

  it("rejects validation after the stored expiry", async () => {
    const issuedAt = new Date(Date.now() - 8 * DAY_MS);
    const result = await redeemPerk(db, {
      accountId,
      perkId: expiredPerkId,
      propertyId,
      idempotencyKey: `perk:${expiredPerkId}:${accountId}`,
      now: issuedAt,
    });
    redemptionIds.push(result.redemption.id);

    const before = (await outboxRows("perk.voucher_redeemed")).length;
    await expect(
      markPerkVoucherRedeemed(db, {
        redemptionId: result.redemption.id,
        actorId: accountId,
      }),
    ).rejects.toThrow(/expired/);

    const [row] = await db
      .select()
      .from(schema.perkRedemptions)
      .where(eq(schema.perkRedemptions.id, result.redemption.id));
    expect(row?.status).toBe("ISSUED");
    expect(await outboxRows("perk.voucher_redeemed")).toHaveLength(before);
  });
});
