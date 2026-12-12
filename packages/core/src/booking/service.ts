import { recordReservation, withSpan } from "@resort/observability";
import { eq, sql } from "drizzle-orm";

import type { EarnCategory, LedgerSource } from "@resort/contracts";

import type { Db } from "../outbox/write.js";
import { writeOutbox } from "../outbox/write.js";
import { loyaltyWallets, reservations, shows } from "../db/schema.js";
import { creditWalletTx, debitWalletTx } from "../wallet/service.js";
import { quoteForPurchase } from "../earn/service.js";

export class SoldOutError extends Error {
  readonly code = "sold_out";
  constructor(readonly remaining: number) {
    super(`Not enough seats left (${remaining})`);
    this.name = "SoldOutError";
  }
}

export class NotFoundError extends Error {
  readonly code = "not_found";
  constructor(what: string) {
    super(`${what} not found`);
    this.name = "NotFoundError";
  }
}

export class InvalidStateError extends Error {
  readonly code = "invalid_state";
  constructor(message: string) {
    super(message);
    this.name = "InvalidStateError";
  }
}

export type CreateReservationInput = {
  accountId: string;
  showId: string;
  seats: number;
};

/** Venue kind -> earn category. Cabanas price as show inventory. */
function categoryForKind(kind: string): EarnCategory {
  if (kind === "DINING") return "DINING";
  if (kind === "TABLE") return "TABLE";
  return "SHOW";
}

function sourceForKind(kind: string): LedgerSource {
  if (kind === "DINING") return "DINING";
  if (kind === "TABLE") return "TABLE";
  return "SHOW";
}

/**
 * Decrements inventory, freezes the earn quote, and emits one outbox event —
 * all in a single Postgres transaction. Points are credited at check-in.
 */
export async function createReservation(db: Db, input: CreateReservationInput) {
  if (!Number.isInteger(input.seats) || input.seats < 1 || input.seats > 8) {
    throw new RangeError("seats must be an integer between 1 and 8");
  }

  return withSpan("booking.create", { "booking.seats": input.seats }, async () => {
    const result = await db.transaction(async (tx) => {
    const locked = await tx.execute<{
      id: string;
      propertyId: string;
      title: string;
      kind: string;
      remaining: number;
      priceCents: number;
    }>(sql`
      select id, property_id as "propertyId", title, kind, remaining, price_cents as "priceCents"
      from shows where id = ${input.showId} for update
    `);
    const show = locked[0];
    if (!show) throw new NotFoundError("Show");
    if (show.remaining < input.seats) throw new SoldOutError(show.remaining);

    const [wallet] = await tx
      .select()
      .from(loyaltyWallets)
      .where(eq(loyaltyWallets.accountId, input.accountId));
    if (!wallet) throw new NotFoundError("Wallet");

    const amountCents = show.priceCents * input.seats;
    const quote = await quoteForPurchase(tx, {
      propertyId: show.propertyId,
      category: categoryForKind(show.kind),
      amountCents,
      tier: wallet.tier,
    });

    await tx
      .update(shows)
      .set({ remaining: sql`${shows.remaining} - ${input.seats}` })
      .where(eq(shows.id, show.id));

    const [reservation] = await tx
      .insert(reservations)
      .values({
        accountId: input.accountId,
        propertyId: show.propertyId,
        showId: show.id,
        status: "CONFIRMED",
        seats: input.seats,
        amountCents,
        earnRuleId: quote.ruleId,
        boostBandId: quote.bandId,
        earnMultiplierBps: quote.multiplierBps,
        pointsQuoted: quote.totalPoints,
      })
      .returning();
    if (!reservation) throw new Error("reservation insert returned nothing");

    await writeOutbox(tx, {
      aggregateType: "reservation",
      aggregateId: reservation.id,
      eventType: "reservation.created",
      payload: {
        reservationId: reservation.id,
        accountId: input.accountId,
        propertyId: show.propertyId,
        showId: show.id,
        seats: input.seats,
        amountCents,
        pointsQuoted: quote.totalPoints,
        multiplierBps: quote.multiplierBps,
        remaining: show.remaining - input.seats,
      },
    });

    return { reservation, quote, showTitle: show.title };
    });
    recordReservation("created", input.seats);
    return result;
  });
}

export async function checkInReservation(db: Db, reservationId: string) {
  return withSpan("booking.check_in", { "booking.reservation_id": reservationId }, async () => {
    const result = await db.transaction(async (tx) => {
    const rows = await tx.execute<{
      id: string;
      accountId: string;
      propertyId: string;
      status: string;
      pointsQuoted: number | null;
      pointsEarned: number | null;
      amountCents: number;
      earnMultiplierBps: number;
      kind: string;
    }>(sql`
      select r.id, r.account_id as "accountId", r.property_id as "propertyId", r.status,
             r.points_quoted as "pointsQuoted", r.points_earned as "pointsEarned",
             r.amount_cents as "amountCents", r.earn_multiplier_bps as "earnMultiplierBps",
             s.kind
      from reservations r join shows s on s.id = r.show_id
      where r.id = ${reservationId} for update
    `);
    const reservation = rows[0];
    if (!reservation) throw new NotFoundError("Reservation");
    if (reservation.status === "CANCELLED") {
      throw new InvalidStateError("Cannot check in a cancelled reservation");
    }
    if (reservation.status === "CHECKED_IN") {
      return { reservation, credited: 0, alreadyCheckedIn: true };
    }

    const points = reservation.pointsQuoted ?? 0;
    if (points > 0) {
      await creditWalletTx(tx, {
        accountId: reservation.accountId,
        propertyId: reservation.propertyId,
        points,
        tierCredits: points,
        source: sourceForKind(reservation.kind),
        multiplierBps: reservation.earnMultiplierBps,
        moneyCents: reservation.amountCents,
        refType: "reservation",
        refId: reservation.id,
        idempotencyKey: `show:${reservation.id}:earn`,
        reason: "show/venue check-in",
      });
    }

    const [updated] = await tx
      .update(reservations)
      .set({ status: "CHECKED_IN", checkedInAt: new Date(), pointsEarned: points })
      .where(eq(reservations.id, reservation.id))
      .returning();
    if (!updated) throw new Error("reservation update returned nothing");

    await writeOutbox(tx, {
      aggregateType: "reservation",
      aggregateId: reservation.id,
      eventType: "reservation.checked_in",
      payload: {
        reservationId: reservation.id,
        accountId: reservation.accountId,
        propertyId: reservation.propertyId,
        pointsEarned: points,
        multiplierBps: reservation.earnMultiplierBps,
      },
    });

    return { reservation: updated, credited: points, alreadyCheckedIn: false };
    });
    recordReservation("checked_in", result.credited > 0 ? 1 : 0);
    return result;
  });
}

export async function cancelReservation(db: Db, reservationId: string) {
  return withSpan("booking.cancel", { "booking.reservation_id": reservationId }, async () => {
    const result = await db.transaction(async (tx) => {
    const rows = await tx.execute<{
      id: string;
      accountId: string;
      propertyId: string;
      showId: string;
      status: string;
      seats: number;
      pointsEarned: number | null;
      amountCents: number;
      earnMultiplierBps: number;
    }>(sql`
      select id, account_id as "accountId", property_id as "propertyId", show_id as "showId",
             status, seats, points_earned as "pointsEarned", amount_cents as "amountCents",
             earn_multiplier_bps as "earnMultiplierBps"
      from reservations where id = ${reservationId} for update
    `);
    const reservation = rows[0];
    if (!reservation) throw new NotFoundError("Reservation");
    if (reservation.status === "CANCELLED") {
      return { reservation, refunded: 0 };
    }

    let refunded = 0;
    if (reservation.status === "CHECKED_IN" && (reservation.pointsEarned ?? 0) > 0) {
      await debitWalletTx(tx, {
        accountId: reservation.accountId,
        propertyId: reservation.propertyId,
        points: reservation.pointsEarned ?? 0,
        source: "REFUND",
        multiplierBps: reservation.earnMultiplierBps,
        moneyCents: reservation.amountCents,
        refType: "reservation",
        refId: reservation.id,
        idempotencyKey: `show:${reservation.id}:refund`,
        reason: "cancellation after check-in",
      });
      refunded = reservation.pointsEarned ?? 0;
    }

    await tx
      .update(shows)
      .set({ remaining: sql`${shows.remaining} + ${reservation.seats}` })
      .where(eq(shows.id, reservation.showId));

    const [updated] = await tx
      .update(reservations)
      .set({ status: "CANCELLED" })
      .where(eq(reservations.id, reservation.id))
      .returning();

    await writeOutbox(tx, {
      aggregateType: "reservation",
      aggregateId: reservation.id,
      eventType: "reservation.cancelled",
      payload: {
        reservationId: reservation.id,
        accountId: reservation.accountId,
        propertyId: reservation.propertyId,
        showId: reservation.showId,
        seats: reservation.seats,
      },
    });

    return { reservation: updated, refunded };
    });
    recordReservation("cancelled", 1);
    return result;
  });
}

export async function listReservations(db: Db, accountId: string) {
  return db
    .select()
    .from(reservations)
    .where(eq(reservations.accountId, accountId))
    .orderBy(sql`${reservations.createdAt} desc`);
}
