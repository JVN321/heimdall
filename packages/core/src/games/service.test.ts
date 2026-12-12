import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  GamePlayConflictError,
  PlayBlockedError,
  GamePlayMemberNotFoundError,
  GamePlayPropertyNotFoundError,
  createDb,
  pointsForStake,
  recordGamePlay,
  schema,
} from "../index.js";

/**
 * Integration proof for the legacy cage ingress. Requires the compose stack
 * (`pnpm docker:up`); the gate runs `db:reset` + `db:seed` first. The member is
 * created here so the assertions do not depend on seeded balances.
 */
const { db, sql } = createDb();
const suffix = randomUUID().slice(0, 8);
const memberEmail = `cage-${suffix}@demo.resort`;
const propertySlug = `cage-${suffix}`;

let groupId = "";
let accountId = "";
let propertyId = "";

async function walletPoints(): Promise<number> {
  const [wallet] = await db
    .select()
    .from(schema.loyaltyWallets)
    .where(eq(schema.loyaltyWallets.accountId, accountId));
  return wallet?.points ?? -1;
}

async function ledgerRows() {
  return db
    .select()
    .from(schema.loyaltyLedger)
    .where(eq(schema.loyaltyLedger.accountId, accountId));
}

async function outboxRows() {
  return db.select().from(schema.outbox).where(eq(schema.outbox.aggregateId, accountId));
}

beforeAll(async () => {
  const [group] = await db
    .insert(schema.resortGroups)
    .values({ name: `Cage Group ${suffix}` })
    .returning();
  if (!group) throw new Error("group insert failed");
  groupId = group.id;

  const [account] = await db
    .insert(schema.accounts)
    .values({
      groupId,
      email: memberEmail,
      displayName: "Cage Test Member",
      passwordHash: "scrypt$deadbeef$deadbeef",
      role: "GUEST",
      cageMemberId: `CAGE-${suffix}`,
    })
    .returning();
  if (!account) throw new Error("account insert failed");
  accountId = account.id;

  const [property] = await db
    .insert(schema.properties)
    .values({
      groupId,
      slug: propertySlug,
      name: `Cage Property ${suffix}`,
      timezone: "Asia/Kolkata",
      currency: "INR",
    })
    .returning();
  if (!property) throw new Error("property insert failed");
  propertyId = property.id;

  await db.insert(schema.loyaltyWallets).values({ accountId });
  await db
    .insert(schema.playLimits)
    .values({ accountId, dailyCapCents: 10_000, spentTodayCents: 0 });
});

afterAll(async () => {
  await db.delete(schema.idempotencyKeys).where(eq(schema.idempotencyKeys.accountId, accountId));
  await db.delete(schema.outbox).where(eq(schema.outbox.aggregateId, accountId));
  await db.delete(schema.loyaltyLedger).where(eq(schema.loyaltyLedger.accountId, accountId));
  await db.delete(schema.playLimits).where(eq(schema.playLimits.accountId, accountId));
  await db.delete(schema.loyaltyWallets).where(eq(schema.loyaltyWallets.accountId, accountId));
  await db.delete(schema.accounts).where(eq(schema.accounts.id, accountId));
  await db.delete(schema.properties).where(eq(schema.properties.id, propertyId));
  await db.delete(schema.resortGroups).where(eq(schema.resortGroups.id, groupId));
  await sql.end();
});

function play(overrides: Partial<Parameters<typeof recordGamePlay>[1]> = {}) {
  return recordGamePlay(db, {
    memberEmail,
    propertySlug,
    game: "Blackjack",
    stakeCents: 2_500,
    idempotencyKey: `cage-${suffix}-default`,
    ...overrides,
  });
}

describe("pointsForStake", () => {
  it("credits one coin per ₹1 and never zero for a live stake", () => {
    expect(pointsForStake(100)).toBe(1);
    expect(pointsForStake(2_500)).toBe(25);
    expect(pointsForStake(99)).toBe(1);
    expect(() => pointsForStake(0)).toThrow(RangeError);
  });
});

describe("recordGamePlay", () => {
  it("credits points, records spend and writes both events in one transaction", async () => {
    const result = await play({ idempotencyKey: `cage-${suffix}-g1` });

    expect(result.points).toBe(25);
    expect(result.gamesPlayed).toBe(1);
    expect(result.spentTodayCents).toBe(2_500);
    expect(result.remainingCents).toBe(7_500);
    expect(result.locked).toBe(false);
    expect(result.eventId).toMatch(/^[0-9a-f-]{36}$/);
    expect(await walletPoints()).toBe(25);

    const ledger = await ledgerRows();
    expect(ledger).toHaveLength(1);
    expect(ledger[0]).toMatchObject({
      accountId,
      propertyId,
      entryType: "CREDIT",
      source: "GAMING",
      points: 25,
      moneyCents: 2_500,
      refType: "game",
      refId: "Blackjack",
      idempotencyKey: `legacy:game-play:cage-${suffix}-g1`,
    });

    const events = await outboxRows();
    expect(events).toHaveLength(2);
    const walletEvent = events.find((event) => event.eventType === "wallet.credited");
    const gameEvent = events.find((event) => event.eventType === "game.play");
    expect(walletEvent?.payload).toMatchObject({ accountId, points: 25, source: "GAMING" });
    expect(gameEvent?.aggregateType).toBe("cage");
    expect(gameEvent?.payload).toMatchObject({
      accountId,
      propertyId,
      groupId,
      game: "Blackjack",
      stakeCents: 2_500,
      points: 25,
      gamesPlayed: 1,
      spentTodayCents: 2_500,
      remainingCents: 7_500,
      locked: false,
      eventId: result.eventId,
    });
  });

  it("honours an explicit points override", async () => {
    const result = await play({
      stakeCents: 1_000,
      points: 77,
      game: "Roulette",
      idempotencyKey: `cage-${suffix}-g2`,
    });

    expect(result.points).toBe(77);
    expect(result.gamesPlayed).toBe(2);
    expect(result.spentTodayCents).toBe(3_500);
    expect(result.remainingCents).toBe(6_500);
    expect(await walletPoints()).toBe(102);

    const ledger = await ledgerRows();
    expect(ledger).toHaveLength(2);
    const roulette = ledger.find((entry) => entry.refId === "Roulette");
    expect(roulette?.points).toBe(77);
  });

  it("replays the same key without double-crediting", async () => {
    const body = {
      stakeCents: 1_000,
      points: 77,
      game: "Roulette",
      idempotencyKey: `cage-${suffix}-g2`,
    };
    const first = await play(body);
    const replay = await play(body);

    expect(replay).toEqual(first);
    expect(await walletPoints()).toBe(102);
    expect(await ledgerRows()).toHaveLength(2);
    expect(await outboxRows()).toHaveLength(4);
  });

  it("rejects reusing a key with a different body", async () => {
    await expect(
      play({
        stakeCents: 2_000,
        points: 77,
        game: "Roulette",
        idempotencyKey: `cage-${suffix}-g2`,
      }),
    ).rejects.toBeInstanceOf(GamePlayConflictError);

    expect(await walletPoints()).toBe(102);
    expect(await ledgerRows()).toHaveLength(2);
  });

  it("locks when the play reaches the cap and blocks the next play", async () => {
    const result = await play({ stakeCents: 6_500, idempotencyKey: `cage-${suffix}-g3` });

    expect(result.points).toBe(65);
    expect(result.spentTodayCents).toBe(10_000);
    expect(result.remainingCents).toBe(0);
    expect(result.locked).toBe(true);
    expect(await walletPoints()).toBe(167);

    const events = await outboxRows();
    expect(events.map((event) => event.eventType).sort()).toEqual([
      "game.play",
      "game.play",
      "game.play",
      "limit.locked",
      "wallet.credited",
      "wallet.credited",
      "wallet.credited",
    ]);

    const blocked = await play({ stakeCents: 100, idempotencyKey: `cage-${suffix}-g4` }).catch(
      (error: unknown) => error,
    );
    expect(blocked).toBeInstanceOf(PlayBlockedError);
    expect(blocked).toMatchObject({ reason: "locked" });
    expect(await walletPoints()).toBe(167);
    expect(await ledgerRows()).toHaveLength(3);
  });

  it("returns 404-style errors for an unknown member or property", async () => {
    await expect(
      play({ memberEmail: `nobody-${suffix}@demo.resort`, idempotencyKey: `cage-${suffix}-g5` }),
    ).rejects.toBeInstanceOf(GamePlayMemberNotFoundError);

    await expect(
      play({ propertySlug: `missing-${suffix}`, idempotencyKey: `cage-${suffix}-g6` }),
    ).rejects.toBeInstanceOf(GamePlayPropertyNotFoundError);
  });

  it("rejects non-positive stakes and point overrides", async () => {
    await expect(
      play({ stakeCents: 0, idempotencyKey: `cage-${suffix}-g7` }),
    ).rejects.toBeInstanceOf(RangeError);
    await expect(
      play({ stakeCents: 100, points: 0, idempotencyKey: `cage-${suffix}-g8` }),
    ).rejects.toBeInstanceOf(RangeError);
  });
});
