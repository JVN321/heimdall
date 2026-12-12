import { createHash } from "node:crypto";

import { eq } from "drizzle-orm";
import { createRoute, z } from "@hono/zod-openapi";
import {
  InsufficientPointsError,
  InvalidStateError,
  NotFoundError,
  SoldOutError,
  cancelReservation,
  checkInReservation,
  claimIdempotency,
  completeIdempotency,
  createReservation,
  listReservations,
  schema,
} from "@resort/core";
import type { AccountRole } from "@resort/core";

import { toReservationDto } from "../dto.js";
import { errorBody } from "../errors.js";
import type { ErrorBody } from "../errors.js";
import {
  cancelResponseSchema,
  checkInResponseSchema,
  createReservationRequestSchema,
  createReservationResponseSchema,
  errorSchema,
  idempotencyHeadersSchema,
  idParamsSchema,
  jsonContent,
  reservationsResponseSchema,
} from "../schemas.js";
import type { AppDeps, AppType } from "../types.js";

const STAFF_ROLES: ReadonlySet<AccountRole> = new Set<AccountRole>([
  "STAFF",
  "PROPERTY_ADMIN",
  "GROUP_ADMIN",
]);

const listReservationsRoute = createRoute({
  method: "get",
  path: "/api/v1/reservations",
  tags: ["Reservations"],
  summary: "The authenticated member's reservations",
  security: [{ bearerAuth: [] }],
  responses: {
    200: jsonContent(reservationsResponseSchema, "Reservations, newest first"),
    401: jsonContent(errorSchema, "Missing or invalid bearer token"),
  },
});

const createReservationRoute = createRoute({
  method: "post",
  path: "/api/v1/reservations",
  tags: ["Reservations"],
  summary: "Book a show/venue seat; requires an Idempotency-Key",
  description:
    "Replays with the same Idempotency-Key return the originally stored response instead of booking twice.",
  security: [{ bearerAuth: [] }],
  request: {
    headers: idempotencyHeadersSchema,
    body: {
      content: { "application/json": { schema: createReservationRequestSchema } },
      required: true,
    },
  },
  responses: {
    201: jsonContent(createReservationResponseSchema, "Reservation with its frozen earn quote"),
    400: jsonContent(errorSchema, "Validation error or missing Idempotency-Key"),
    401: jsonContent(errorSchema, "Missing or invalid bearer token"),
    404: jsonContent(errorSchema, "Show not found"),
    409: jsonContent(errorSchema, "Sold out or idempotency conflict"),
  },
});

const checkInRoute = createRoute({
  method: "post",
  path: "/api/v1/reservations/{id}/check-in",
  tags: ["Reservations", "Staff"],
  summary: "Check a guest in (STAFF / PROPERTY_ADMIN / GROUP_ADMIN)",
  description:
    "Credits the frozen quote to the guest's wallet inside the same transaction as the status change.",
  security: [{ bearerAuth: [] }],
  request: { params: idParamsSchema },
  responses: {
    200: jsonContent(checkInResponseSchema, "Checked-in reservation and points credited"),
    400: jsonContent(errorSchema, "Invalid reservation id"),
    401: jsonContent(errorSchema, "Missing or invalid bearer token"),
    403: jsonContent(errorSchema, "Role is not allowed, or property scope mismatch"),
    404: jsonContent(errorSchema, "Reservation not found"),
    409: jsonContent(errorSchema, "Reservation is cancelled"),
  },
});

const cancelRoute = createRoute({
  method: "post",
  path: "/api/v1/reservations/{id}/cancel",
  tags: ["Reservations"],
  summary: "Cancel one of your own reservations",
  description: "A checked-in reservation refunds the credited points with a mirror ledger row.",
  security: [{ bearerAuth: [] }],
  request: { params: idParamsSchema },
  responses: {
    200: jsonContent(cancelResponseSchema, "Cancelled reservation and refund amount"),
    400: jsonContent(errorSchema, "Invalid reservation id"),
    401: jsonContent(errorSchema, "Missing or invalid bearer token"),
    403: jsonContent(errorSchema, "Reservation belongs to another member"),
    404: jsonContent(errorSchema, "Reservation not found"),
    409: jsonContent(errorSchema, "Refund could not be applied"),
  },
});

/**
 * Responses stored for idempotent replay. The stored body is exactly what the
 * original caller saw, including failures, so retrying a sold-out booking never
 * silently succeeds later.
 */
const storedResponseSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal(201), body: createReservationResponseSchema }),
  z.object({ status: z.literal(400), body: errorSchema }),
  z.object({ status: z.literal(404), body: errorSchema }),
  z.object({ status: z.literal(409), body: errorSchema }),
]);

type BookingFailureStatus = 400 | 404 | 409;

function mapBookingError(error: unknown): { status: BookingFailureStatus; body: ErrorBody } | null {
  if (error instanceof SoldOutError) {
    return { status: 409, body: errorBody("sold_out", error.message) };
  }
  if (error instanceof NotFoundError) {
    return { status: 404, body: errorBody("not_found", error.message) };
  }
  if (error instanceof InvalidStateError) {
    return { status: 409, body: errorBody("invalid_state", error.message) };
  }
  if (error instanceof InsufficientPointsError) {
    return { status: 409, body: errorBody("insufficient_points", error.message) };
  }
  if (error instanceof RangeError) {
    return { status: 400, body: errorBody("validation_error", error.message) };
  }
  return null;
}

async function findReservationRow(deps: AppDeps, id: string) {
  const [row] = await deps.db
    .select()
    .from(schema.reservations)
    .where(eq(schema.reservations.id, id));
  return row ?? null;
}

export function registerReservationRoutes(app: AppType, deps: AppDeps): void {
  app.openapi(listReservationsRoute, async (c) => {
    const account = c.get("account");
    const rows = await listReservations(deps.db, account.id);
    return c.json({ reservations: rows.map(toReservationDto) }, 200);
  });

  app.openapi(createReservationRoute, async (c) => {
    const account = c.get("account");
    const input = c.req.valid("json");
    const rawKey = c.req.header("idempotency-key")?.trim() ?? "";
    if (rawKey.length < 8 || rawKey.length > 200) {
      return c.json(
        errorBody("validation_error", "A valid Idempotency-Key header is required", [
          {
            path: ["header", "Idempotency-Key"],
            message: "Send a unique key of 8-200 characters",
          },
        ]),
        400,
      );
    }

    // Scope the stored key to the account so one member's key can never replay
    // another member's reservation (the table's key is globally unique).
    const storedKey = `reservations:${account.id}:${rawKey}`;
    const requestHash = createHash("sha256")
      .update(JSON.stringify({ showId: input.showId, seats: input.seats }))
      .digest("hex");

    let replayed: unknown = null;
    let hasReplay = false;
    try {
      const claim = await claimIdempotency(deps.db, {
        key: storedKey,
        accountId: account.id,
        endpoint: "POST /api/v1/reservations",
        requestHash,
      });
      if (claim.replay !== null) {
        hasReplay = true;
        replayed = claim.replay;
      }
    } catch (error) {
      // Drizzle wraps the Postgres 23505 in its own error, so core's duplicate
      // detection can miss a concurrent/repeat claim. Re-read the stored row —
      // if it exists this is a replay, not a server failure.
      const [existing] = await deps.db
        .select()
        .from(schema.idempotencyKeys)
        .where(eq(schema.idempotencyKeys.key, storedKey));
      if (!existing) throw error;
      if (existing.requestHash !== requestHash) {
        return c.json(
          errorBody("invalid_state", "Idempotency key reused with a different request body"),
          409,
        );
      }
      hasReplay = true;
      replayed = existing.response;
    }

    if (hasReplay) {
      const stored = storedResponseSchema.safeParse(replayed);
      if (!stored.success) {
        return c.json(errorBody("invalid_state", "Stored idempotent response is unreadable"), 409);
      }
      if (stored.data.status === 201) {
        return c.json(stored.data.body, 201);
      }
      return c.json(stored.data.body, stored.data.status);
    }

    try {
      const result = await createReservation(deps.db, {
        accountId: account.id,
        showId: input.showId,
        seats: input.seats,
      });
      const body = {
        reservation: toReservationDto(result.reservation),
        earn: result.quote,
        showTitle: result.showTitle,
      };

      // Claim/complete bracket the core transaction rather than sharing it; the
      // stored envelope makes a retry after a crash deterministic for the client.
      await completeIdempotency(deps.db, storedKey, { status: 201, body });

      return c.json(body, 201);
    } catch (error) {
      const failure = mapBookingError(error);
      if (!failure) throw error;
      await completeIdempotency(deps.db, storedKey, failure);
      return c.json(failure.body, failure.status);
    }
  });

  app.openapi(checkInRoute, async (c) => {
    const account = c.get("account");
    const { id } = c.req.valid("param");

    if (!STAFF_ROLES.has(account.role)) {
      return c.json(errorBody("forbidden", "Check-in requires a staff or admin role"), 403);
    }

    const existing = await findReservationRow(deps, id);
    if (!existing) {
      return c.json(errorBody("not_found", "Reservation not found"), 404);
    }

    // STAFF and PROPERTY_ADMIN are pinned to their own property; the role and
    // property scope come from the account row, not from the request.
    if (
      (account.role === "STAFF" || account.role === "PROPERTY_ADMIN") &&
      existing.propertyId !== account.propertyId
    ) {
      return c.json(errorBody("forbidden", "Reservation belongs to another property"), 403);
    }

    try {
      const result = await checkInReservation(deps.db, id);
      const row = await findReservationRow(deps, id);
      if (!row) throw new Error(`Reservation ${id} disappeared after check-in`);
      return c.json(
        {
          reservation: toReservationDto(row),
          credited: result.credited,
          alreadyCheckedIn: result.alreadyCheckedIn,
        },
        200,
      );
    } catch (error) {
      const failure = mapBookingError(error);
      if (!failure) throw error;
      return c.json(failure.body, failure.status);
    }
  });

  app.openapi(cancelRoute, async (c) => {
    const account = c.get("account");
    const { id } = c.req.valid("param");

    const existing = await findReservationRow(deps, id);
    if (!existing) {
      return c.json(errorBody("not_found", "Reservation not found"), 404);
    }
    if (existing.accountId !== account.id) {
      return c.json(errorBody("forbidden", "Reservation belongs to another member"), 403);
    }

    try {
      const result = await cancelReservation(deps.db, id);
      const row = await findReservationRow(deps, id);
      if (!row) throw new Error(`Reservation ${id} disappeared after cancel`);
      return c.json({ reservation: toReservationDto(row), refunded: result.refunded }, 200);
    } catch (error) {
      const failure = mapBookingError(error);
      if (!failure) throw error;
      return c.json(failure.body, failure.status);
    }
  });
}
