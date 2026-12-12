import { eq, sql } from "drizzle-orm";

import type { Db, DbOrTx } from "../outbox/write.js";
import { writeOutbox } from "../outbox/write.js";
import { playLimits } from "../db/schema.js";

export type SpendResult = {
  limits: typeof playLimits.$inferSelect;
  lockedNow: boolean;
};

export type SetLimitsInput = {
  dailyCapCents?: number | null;
  sessionLimitMinutes?: number | null;
};

export async function getLimits(db: Db, accountId: string) {
  const [limits] = await db.select().from(playLimits).where(eq(playLimits.accountId, accountId));
  return limits ?? null;
}

/** Upsert. Limits are group-wide by design; there is no property argument. */
export async function setLimits(db: Db, accountId: string, input: SetLimitsInput) {
  return db.transaction(async (tx) => {
    const [limits] = await tx
      .insert(playLimits)
      .values({
        accountId,
        dailyCapCents: input.dailyCapCents ?? null,
        sessionLimitMinutes: input.sessionLimitMinutes ?? null,
      })
      .onConflictDoUpdate({
        target: playLimits.accountId,
        set: {
          ...(input.dailyCapCents !== undefined ? { dailyCapCents: input.dailyCapCents } : {}),
          ...(input.sessionLimitMinutes !== undefined
            ? { sessionLimitMinutes: input.sessionLimitMinutes }
            : {}),
          updatedAt: new Date(),
        },
      })
      .returning();
    if (!limits) throw new Error("limits upsert returned nothing");

    await writeOutbox(tx, {
      aggregateType: "limit",
      aggregateId: accountId,
      eventType: "limit.updated",
      payload: {
        accountId,
        dailyCapCents: limits.dailyCapCents,
        sessionLimitMinutes: limits.sessionLimitMinutes,
      },
    });

    return limits;
  });
}

/**
 * Records real-world spend inside a caller-owned transaction (the legacy cage
 * game play uses this). Locks top-ups the moment the cap is reached. The lock
 * is server-side; the UI only reflects it.
 */
export async function recordSpendTx(
  exec: DbOrTx,
  accountId: string,
  amountCents: number,
): Promise<SpendResult> {
  if (!Number.isInteger(amountCents) || amountCents <= 0) {
    throw new RangeError("amountCents must be a positive integer");
  }

  const [limits] = await exec
    .update(playLimits)
    .set({
      spentTodayCents: sql`${playLimits.spentTodayCents} + ${amountCents}`,
      updatedAt: new Date(),
    })
    .where(eq(playLimits.accountId, accountId))
    .returning();
  if (!limits) throw new Error(`No play limits row for account ${accountId}`);

  const shouldLock =
    limits.dailyCapCents !== null &&
    limits.spentTodayCents >= limits.dailyCapCents &&
    !limits.locked;

  if (!shouldLock) return { limits, lockedNow: false };

  const [locked] = await exec
    .update(playLimits)
    .set({ locked: true, lockedAt: new Date(), updatedAt: new Date() })
    .where(eq(playLimits.accountId, accountId))
    .returning();
  if (!locked) throw new Error("lock update returned nothing");

  await writeOutbox(exec, {
    aggregateType: "limit",
    aggregateId: accountId,
    eventType: "limit.locked",
    payload: {
      accountId,
      reason: "daily_cap_reached",
      spentTodayCents: locked.spentTodayCents,
      dailyCapCents: locked.dailyCapCents,
    },
  });

  return { limits: locked, lockedNow: true };
}

export async function recordSpend(
  db: Db,
  accountId: string,
  amountCents: number,
): Promise<SpendResult> {
  return db.transaction((tx) => recordSpendTx(tx, accountId, amountCents));
}

export type TopUpDecision = { allowed: boolean; reason: string | null };

/** Called by the top-up mutation before touching the gaming wallet. */
export async function topUpCheck(db: Db, accountId: string): Promise<TopUpDecision> {
  const limits = await getLimits(db, accountId);
  if (!limits) return { allowed: true, reason: null };
  if (limits.locked) return { allowed: false, reason: "self_exclusion_or_lock" };
  if (limits.dailyCapCents !== null && limits.spentTodayCents >= limits.dailyCapCents) {
    return { allowed: false, reason: "daily_cap_reached" };
  }
  return { allowed: true, reason: null };
}

/** Demo helper: reset today's spend without touching the lock (admin only). */
export async function resetDailySpend(db: Db, accountId: string) {
  const [limits] = await db
    .update(playLimits)
    .set({ spentTodayCents: 0, updatedAt: new Date() })
    .where(eq(playLimits.accountId, accountId))
    .returning();
  return limits ?? null;
}
