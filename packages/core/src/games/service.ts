import { createHash, randomUUID } from "node:crypto";

import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";

import {
  accounts,
  idempotencyKeys,
  loyaltyLedger,
  loyaltyWallets,
  playLimits,
  properties,
} from "../db/schema.js";
import { recordSpendTx } from "../limits/service.js";
import type { Db, DbOrTx } from "../outbox/write.js";
import { writeOutbox } from "../outbox/write.js";
import { creditWalletTx } from "../wallet/service.js";

/**
 * Legacy cage game-play ingress.
 *
 * The legacy system knows a member by email, a property by slug and a game by
 * name; it does not know wallet or limit internals. This service resolves those
 * handles and applies the whole play — spend meter, GAMING credit and outbox
 * markers — in one Postgres transaction so a crash cannot half-charge a member.
 */

/** Coins issued per ₹1 (100 paise) of stake, mirroring the GAMING base rate. */
export const GAME_PLAY_POINTS_PER_100_CENTS = 1;

export type RecordGamePlayInput = {
  memberEmail: string;
  propertySlug: string;
  game: string;
  stakeCents: number;
  points?: number;
  idempotencyKey: string;
};

export type GamePlayResult = {
  accountId: string;
  points: number;
  gamesPlayed: number;
  spentTodayCents: number;
  remainingCents: number | null;
  locked: boolean;
  eventId: string;
};

export class GamePlayMemberNotFoundError extends Error {
  readonly code = "member_not_found";
  constructor(readonly email: string) {
    super(`No active member with email ${email}`);
    this.name = "GamePlayMemberNotFoundError";
  }
}

export class GamePlayPropertyNotFoundError extends Error {
  readonly code = "property_not_found";
  constructor(readonly slug: string) {
    super(`No active property with slug ${slug}`);
    this.name = "GamePlayPropertyNotFoundError";
  }
}

export type PlayBlockedReason = "locked" | "daily_cap_reached";

export class PlayBlockedError extends Error {
  readonly code = "play_blocked";
  constructor(readonly reason: PlayBlockedReason) {
    super(
      reason === "locked"
        ? "Play blocked: this member's play limits are locked"
        : "Play blocked: this member's daily cap is reached",
    );
    this.name = "PlayBlockedError";
  }
}

export class GamePlayConflictError extends Error {
  readonly code = "game_play_conflict";
  constructor(message = "Idempotency key reused with a different game play") {
    super(message);
    this.name = "GamePlayConflictError";
  }
}

export class GamePlayInProgressError extends Error {
  readonly code = "game_play_in_progress";
  constructor() {
    super("A game play with this idempotency key is still being processed; retry shortly");
    this.name = "GamePlayInProgressError";
  }
}

const storedResultSchema = z.object({
  accountId: z.uuid(),
  points: z.number().int(),
  gamesPlayed: z.number().int(),
  spentTodayCents: z.number().int(),
  remainingCents: z.number().int().nullable(),
  locked: z.boolean(),
  eventId: z.uuid(),
});

/** Default credit: one coin per whole ₹1, but never zero for a real stake. */
export function pointsForStake(stakeCents: number): number {
  if (!Number.isInteger(stakeCents) || stakeCents <= 0) {
    throw new RangeError("stakeCents must be a positive integer");
  }
  return Math.max(1, Math.floor((stakeCents * GAME_PLAY_POINTS_PER_100_CENTS) / 100));
}

function normalizedEmail(value: string): string {
  return value.trim().toLowerCase();
}

function normalizedSlug(value: string): string {
  return value.trim().toLowerCase();
}

function requestHash(input: RecordGamePlayInput): string {
  return createHash("sha256")
    .update(
      JSON.stringify({
        memberEmail: normalizedEmail(input.memberEmail),
        propertySlug: normalizedSlug(input.propertySlug),
        game: input.game.trim(),
        stakeCents: input.stakeCents,
        points: input.points ?? null,
      }),
    )
    .digest("hex");
}

function storedKeyFor(idempotencyKey: string): string {
  return `legacy:game-play:${idempotencyKey}`;
}

function replayStoredResponse(
  row: typeof idempotencyKeys.$inferSelect,
  hash: string,
): GamePlayResult {
  if (row.requestHash !== hash) throw new GamePlayConflictError();

  const stored = row.response;
  if (stored === null || typeof stored !== "object") {
    throw new GamePlayConflictError("Stored game play response is unreadable");
  }
  if (Object.keys(stored).length === 0) throw new GamePlayInProgressError();

  const parsed = storedResultSchema.safeParse(stored);
  if (!parsed.success) throw new GamePlayConflictError("Stored game play response is unreadable");
  return parsed.data;
}

async function findMember(exec: DbOrTx, email: string) {
  // Case-insensitive equality, not ILIKE: an email local part may contain SQL
  // wildcard characters, which must never widen the member lookup.
  const [account] = await exec
    .select()
    .from(accounts)
    .where(and(sql`lower(${accounts.email}) = ${email}`, eq(accounts.status, "ACTIVE")))
    .limit(1);
  return account ?? null;
}

async function countGamesPlayed(exec: DbOrTx, accountId: string): Promise<number> {
  const [row] = await exec
    .select({ count: sql<number>`count(*)::int` })
    .from(loyaltyLedger)
    .where(and(eq(loyaltyLedger.accountId, accountId), eq(loyaltyLedger.source, "GAMING")));
  return row?.count ?? 0;
}

/**
 * Applies one cage play and returns the wallet/limit snapshot the legacy screen
 * displays. Replays of the same idempotency key return the stored snapshot
 * without touching the wallet, ledger or outbox.
 */
export async function recordGamePlay(db: Db, input: RecordGamePlayInput): Promise<GamePlayResult> {
  const stakeCents = input.stakeCents;
  if (!Number.isInteger(stakeCents) || stakeCents <= 0) {
    throw new RangeError("stakeCents must be a positive integer");
  }
  if (input.points !== undefined && (!Number.isInteger(input.points) || input.points <= 0)) {
    throw new RangeError("points must be a positive integer when provided");
  }

  const game = input.game.trim();
  if (!game) throw new RangeError("game is required");

  const idempotencyKey = input.idempotencyKey.trim();
  if (!idempotencyKey) throw new RangeError("idempotencyKey is required");

  const storedKey = storedKeyFor(idempotencyKey);
  const hash = requestHash(input);

  // Fast path: a completed replay never enters the write transaction.
  const [existing] = await db
    .select()
    .from(idempotencyKeys)
    .where(eq(idempotencyKeys.key, storedKey))
    .limit(1);
  if (existing) return replayStoredResponse(existing, hash);

  return db.transaction(async (tx) => {
    const memberEmail = normalizedEmail(input.memberEmail);
    const account = await findMember(tx, memberEmail);
    if (!account) throw new GamePlayMemberNotFoundError(memberEmail);

    const propertySlug = normalizedSlug(input.propertySlug);
    const [property] = await tx
      .select()
      .from(properties)
      .where(and(eq(properties.slug, propertySlug), eq(properties.status, "ACTIVE")))
      .limit(1);
    if (!property || property.groupId !== account.groupId) {
      throw new GamePlayPropertyNotFoundError(propertySlug);
    }

    const [wallet] = await tx
      .select({ accountId: loyaltyWallets.accountId })
      .from(loyaltyWallets)
      .where(eq(loyaltyWallets.accountId, account.id))
      .limit(1);
    if (!wallet) throw new GamePlayMemberNotFoundError(memberEmail);

    // Claim first so a concurrent replay blocks on the unique key instead of
    // spending and crediting twice. onConflictDoNothing keeps the transaction
    // alive; the loser then reads the winner's committed snapshot.
    const [claim] = await tx
      .insert(idempotencyKeys)
      .values({
        key: storedKey,
        accountId: account.id,
        endpoint: "POST /api/v1/legacy/game-play",
        requestHash: hash,
      })
      .onConflictDoNothing({ target: idempotencyKeys.key })
      .returning();

    if (!claim) {
      const [committed] = await tx
        .select()
        .from(idempotencyKeys)
        .where(eq(idempotencyKeys.key, storedKey))
        .limit(1);
      if (!committed) {
        throw new GamePlayInProgressError();
      }
      return replayStoredResponse(committed, hash);
    }

    // Lock the limit row for the rest of the transaction so the guard and the
    // spend update cannot interleave with another play.
    const [limits] = await tx
      .select()
      .from(playLimits)
      .where(eq(playLimits.accountId, account.id))
      .for("update");

    let spentTodayCents = 0;
    let remainingCents: number | null = null;
    let locked = false;

    if (limits) {
      if (limits.locked) throw new PlayBlockedError("locked");
      if (limits.dailyCapCents !== null && limits.spentTodayCents >= limits.dailyCapCents) {
        throw new PlayBlockedError("daily_cap_reached");
      }

      const spend = await recordSpendTx(tx, account.id, stakeCents);
      spentTodayCents = spend.limits.spentTodayCents;
      locked = spend.limits.locked;
      remainingCents =
        spend.limits.dailyCapCents === null
          ? null
          : Math.max(0, spend.limits.dailyCapCents - spend.limits.spentTodayCents);
    }

    const points = input.points ?? pointsForStake(stakeCents);
    const credit = await creditWalletTx(tx, {
      accountId: account.id,
      propertyId: property.id,
      points,
      // Gaming play progresses tier at the same rate as points; gaming spend is
      // never occupancy-boosted, so no multiplier is applied here.
      tierCredits: points,
      source: "GAMING",
      moneyCents: stakeCents,
      refType: "game",
      refId: game,
      idempotencyKey: storedKey,
      reason: `legacy cage: ${game}`,
    });

    const gamesPlayed = await countGamesPlayed(tx, account.id);

    const eventId = await writeOutbox(tx, {
      aggregateType: "cage",
      aggregateId: account.id,
      eventType: "game.play",
      payload: {
        accountId: account.id,
        memberEmail: account.email,
        propertyId: property.id,
        propertySlug: property.slug,
        groupId: property.groupId,
        game,
        stakeCents,
        points,
        gamesPlayed,
        spentTodayCents,
        remainingCents,
        locked,
        ledgerId: credit.entry.id,
        idempotencyKey,
      },
    });

    const result: GamePlayResult = {
      accountId: account.id,
      points,
      gamesPlayed,
      spentTodayCents,
      remainingCents,
      locked,
      eventId,
    };

    await tx
      .update(idempotencyKeys)
      .set({ response: result })
      .where(eq(idempotencyKeys.key, storedKey));

    return result;
  });
}

/** Generates a fresh key for clients that do not keep one (one play per call). */
export function newGamePlayKey(): string {
  return randomUUID();
}
