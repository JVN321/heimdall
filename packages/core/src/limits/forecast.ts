import { and, eq, gte, sql } from "drizzle-orm";

import { tierForTierCredits } from "@resort/contracts";

import { NotFoundError } from "../booking/service.js";
import { loyaltyLedger, loyaltyWallets, playLimits, walletCashEntries } from "../db/schema.js";
import type { Db } from "../outbox/write.js";
import { tierConfigsForAccount } from "../tiers/service.js";

/**
 * Pace forecast for the play-limit screen.
 *
 * The rate is the member's recorded floor spend, never their bookings or
 * top-ups: only the spend simulator writes `ref_type = 'simulate_spend'`, so a
 * hotel charge cannot inflate the projected time to the daily cap.
 */

const RATE_WINDOW_MINUTES = 60;
const VISIT_HISTORY_DAYS = 180;

/**
 * Gaming issues one point per whole ₹1. This mirrors
 * `GAME_PLAY_POINTS_PER_100_CENTS` in the games service; importing it here would
 * create a cycle (games → limits → games), so the rate is restated locally.
 */
const PLAY_POINTS_PER_100_CENTS = 1;

const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = 86_400_000;

export type PlayForecast = {
  /** Sum of simulator DEBITs inside the rate window, in paise per hour. */
  spendRateCentsPerHour: number;
  rateWindowMinutes: number;
  spentTodayCents: number;
  dailyCapCents: number | null;
  remainingCents: number | null;
  /** 0 when the cap is reached or the account is locked; null without cap/rate. */
  minutesToCap: number | null;
  projectedCapAt: Date | null;
  additionalPointsAtCap: number | null;
  projectedPoints: number | null;
  projectedTier: string | null;
  currentTier: string;
  nextTier: string | null;
  pointsToNextTier: number;
  /** Mean points per UTC play day; 0 when the member has no earning history. */
  averageVisitPoints: number;
  estimatedVisitsToNextTier: number | null;
};

/** Mean points per UTC day across the supplied ledger rows, rounded to an Int. */
function meanPointsPerUtcDay(rows: readonly { createdAt: Date; points: number }[]): number {
  if (rows.length === 0) return 0;

  const pointsByDay = new Map<string, number>();
  for (const row of rows) {
    // UTC day, not the property timezone: the 180-day window is group-wide and
    // a member may play at several properties in one trip.
    const day = row.createdAt.toISOString().slice(0, 10);
    pointsByDay.set(day, (pointsByDay.get(day) ?? 0) + row.points);
  }

  let total = 0;
  for (const points of pointsByDay.values()) total += points;
  return Math.round(total / pointsByDay.size);
}

/**
 * One read-only forecast. Everything is derived inside this call — the stored
 * wallet tier label is ignored because an admin may have just moved the ladder.
 */
export async function getPlayForecast(
  db: Db,
  accountId: string,
  now: Date = new Date(),
): Promise<PlayForecast> {
  const windowStart = new Date(now.getTime() - RATE_WINDOW_MINUTES * MS_PER_MINUTE);
  const historyStart = new Date(now.getTime() - VISIT_HISTORY_DAYS * MS_PER_DAY);

  const [walletRows, limitRows, rateRows, history, ladder] = await Promise.all([
    db
      .select({
        points: loyaltyWallets.points,
        tierCredits: loyaltyWallets.tierCredits,
      })
      .from(loyaltyWallets)
      .where(eq(loyaltyWallets.accountId, accountId)),
    db
      .select({
        dailyCapCents: playLimits.dailyCapCents,
        spentTodayCents: playLimits.spentTodayCents,
        locked: playLimits.locked,
      })
      .from(playLimits)
      .where(eq(playLimits.accountId, accountId)),
    db
      .select({
        total: sql<number>`coalesce(sum(${walletCashEntries.amountCents}), 0)::int`,
      })
      .from(walletCashEntries)
      .where(
        and(
          eq(walletCashEntries.accountId, accountId),
          eq(walletCashEntries.entryType, "DEBIT"),
          eq(walletCashEntries.refType, "simulate_spend"),
          gte(walletCashEntries.createdAt, windowStart),
        ),
      ),
    db
      .select({
        source: loyaltyLedger.source,
        points: loyaltyLedger.points,
        createdAt: loyaltyLedger.createdAt,
      })
      .from(loyaltyLedger)
      .where(
        and(
          eq(loyaltyLedger.accountId, accountId),
          eq(loyaltyLedger.entryType, "CREDIT"),
          gte(loyaltyLedger.createdAt, historyStart),
        ),
      ),
    tierConfigsForAccount(db, accountId),
  ]);

  const wallet = walletRows[0];
  if (!wallet) throw new NotFoundError("Wallet");

  const limits = limitRows[0];
  const spendRateCentsPerHour = rateRows[0]?.total ?? 0;
  const spentTodayCents = limits?.spentTodayCents ?? 0;
  const dailyCapCents = limits?.dailyCapCents ?? null;
  const locked = limits?.locked ?? false;

  const remainingCents =
    dailyCapCents === null ? null : Math.max(0, dailyCapCents - spentTodayCents);
  const capReached = dailyCapCents !== null && spentTodayCents >= dailyCapCents;
  // A reached cap or a staff lock both mean no further play today.
  const blocked = locked || capReached;

  const minutesToCap =
    dailyCapCents === null
      ? null
      : blocked
        ? 0
        : spendRateCentsPerHour > 0
          ? Math.ceil(((remainingCents ?? 0) * RATE_WINDOW_MINUTES) / spendRateCentsPerHour)
          : null;

  const projectedCapAt =
    minutesToCap === null || blocked
      ? null
      : new Date(now.getTime() + minutesToCap * MS_PER_MINUTE);

  // Points at the cap depend only on the cap that is left, not on the pace.
  const additionalPointsAtCap =
    remainingCents === null ? null : Math.floor((remainingCents * PLAY_POINTS_PER_100_CENTS) / 100);
  const projectedPoints =
    additionalPointsAtCap === null ? null : wallet.points + additionalPointsAtCap;
  const projectedTier =
    additionalPointsAtCap === null
      ? null
      : tierForTierCredits(wallet.tierCredits + additionalPointsAtCap, ladder);

  const currentTier = tierForTierCredits(wallet.tierCredits, ladder);
  // `ladder` is ascending; the first rung above the member's credits is next.
  const nextRung = ladder.find((tier) => tier.minTierCredits > wallet.tierCredits) ?? null;
  const pointsToNextTier = nextRung === null ? 0 : nextRung.minTierCredits - wallet.tierCredits;

  const gamingHistory = history.filter((row) => row.source === "GAMING");
  const averageVisitPoints =
    gamingHistory.length > 0 ? meanPointsPerUtcDay(gamingHistory) : meanPointsPerUtcDay(history);

  const estimatedVisitsToNextTier =
    nextRung !== null && averageVisitPoints > 0
      ? Math.ceil(pointsToNextTier / averageVisitPoints)
      : null;

  return {
    spendRateCentsPerHour,
    rateWindowMinutes: RATE_WINDOW_MINUTES,
    spentTodayCents,
    dailyCapCents,
    remainingCents,
    minutesToCap,
    projectedCapAt,
    additionalPointsAtCap,
    projectedPoints,
    projectedTier,
    currentTier,
    nextTier: nextRung?.name ?? null,
    pointsToNextTier,
    averageVisitPoints,
    estimatedVisitsToNextTier,
  };
}
