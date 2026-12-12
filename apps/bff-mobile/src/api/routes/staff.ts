import { asc, eq } from "drizzle-orm";
import { createRoute } from "@hono/zod-openapi";
import {
  InvalidStateError,
  NotFoundError,
  createVenue,
  listPropertyReservations,
  schema,
} from "@resort/core";
import type { AuthenticatedAccount } from "@resort/core";

import { toPropertyReservationDto, toVenueDto } from "../dto.js";
import { errorBody } from "../errors.js";
import {
  createVenueRequestSchema,
  errorSchema,
  jsonContent,
  staffReservationsQuerySchema,
  staffReservationsResponseSchema,
  venueSchema,
} from "../schemas.js";
import type { AppDeps, AppType } from "../types.js";

/**
 * Front-desk endpoints. The role and property scope always come from the
 * account row (re-read per request in bearerAuth), never from the body, so a
 * staff member can never point a write at a foreign property.
 */
const STAFF_ROLES: ReadonlySet<AuthenticatedAccount["role"]> = new Set([
  "STAFF",
  "PROPERTY_ADMIN",
  "GROUP_ADMIN",
]);

type ScopeResolution =
  | { kind: "ok"; propertyId: string }
  | { kind: "error"; status: 403 | 404; code: "forbidden" | "not_found"; message: string };

/**
 * Property-scoped roles are pinned to `account.propertyId`. GROUP_ADMIN has no
 * scope of its own, so an explicit propertyId (validated against the group) or
 * the group's first property is used instead.
 */
async function resolvePropertyScope(
  deps: AppDeps,
  account: AuthenticatedAccount,
  requested?: string,
): Promise<ScopeResolution> {
  if (account.propertyId) {
    if (requested !== undefined && requested !== account.propertyId) {
      return {
        kind: "error",
        status: 403,
        code: "forbidden",
        message: "You may only act on your own property",
      };
    }
    return { kind: "ok", propertyId: account.propertyId };
  }

  if (requested !== undefined) {
    const [property] = await deps.db
      .select({ id: schema.properties.id, groupId: schema.properties.groupId })
      .from(schema.properties)
      .where(eq(schema.properties.id, requested));
    if (!property || property.groupId !== account.groupId) {
      return { kind: "error", status: 404, code: "not_found", message: "Property not found" };
    }
    return { kind: "ok", propertyId: property.id };
  }

  const [first] = await deps.db
    .select({ id: schema.properties.id })
    .from(schema.properties)
    .where(eq(schema.properties.groupId, account.groupId))
    .orderBy(asc(schema.properties.slug))
    .limit(1);
  if (!first) {
    return { kind: "error", status: 404, code: "not_found", message: "No property available" };
  }
  return { kind: "ok", propertyId: first.id };
}

const staffReservationsRoute = createRoute({
  method: "get",
  path: "/api/v1/staff/reservations",
  tags: ["Staff"],
  summary: "Reservations at the staff member's property",
  security: [{ bearerAuth: [] }],
  request: { query: staffReservationsQuerySchema },
  responses: {
    200: jsonContent(staffReservationsResponseSchema, "Property reservations, newest first"),
    401: jsonContent(errorSchema, "Missing or invalid bearer token"),
    403: jsonContent(errorSchema, "Role is not allowed, or property scope mismatch"),
    404: jsonContent(errorSchema, "No property available"),
  },
});

const staffCreateEventRoute = createRoute({
  method: "post",
  path: "/api/v1/staff/events",
  tags: ["Staff"],
  summary: "Host an event (venue) at the staff member's property",
  security: [{ bearerAuth: [] }],
  request: {
    body: {
      content: { "application/json": { schema: createVenueRequestSchema } },
      required: true,
    },
  },
  responses: {
    201: jsonContent(venueSchema, "Created venue"),
    400: jsonContent(errorSchema, "Invalid request body"),
    401: jsonContent(errorSchema, "Missing or invalid bearer token"),
    403: jsonContent(errorSchema, "Role is not allowed, or property scope mismatch"),
    404: jsonContent(errorSchema, "Unknown property"),
  },
});

export function registerStaffRoutes(app: AppType, deps: AppDeps): void {
  app.openapi(staffReservationsRoute, async (c) => {
    const account = c.get("account");
    if (!STAFF_ROLES.has(account.role)) {
      return c.json(errorBody("forbidden", "Staff role required"), 403);
    }

    const { propertyId, showId } = c.req.valid("query");
    const scope = await resolvePropertyScope(deps, account, propertyId);
    if (scope.kind === "error") {
      return c.json(errorBody(scope.code, scope.message), scope.status);
    }

    const rows = await listPropertyReservations(deps.db, {
      propertyId: scope.propertyId,
      ...(showId === undefined ? {} : { showId }),
    });
    return c.json({ reservations: rows.map(toPropertyReservationDto) }, 200);
  });

  app.openapi(staffCreateEventRoute, async (c) => {
    const account = c.get("account");
    if (!STAFF_ROLES.has(account.role)) {
      return c.json(errorBody("forbidden", "Staff role required"), 403);
    }

    const input = c.req.valid("json");
    const scope = await resolvePropertyScope(deps, account, input.propertyId);
    if (scope.kind === "error") {
      return c.json(errorBody(scope.code, scope.message), scope.status);
    }

    try {
      const venue = await createVenue(deps.db, {
        propertyId: scope.propertyId,
        title: input.title,
        kind: input.kind,
        startsAt: new Date(input.startsAt),
        capacity: input.capacity,
        priceCents: input.priceCents,
      });
      return c.json(toVenueDto(venue), 201);
    } catch (error) {
      if (error instanceof InvalidStateError) {
        return c.json(errorBody("validation_error", error.message), 400);
      }
      if (error instanceof NotFoundError) {
        return c.json(errorBody("not_found", error.message), 404);
      }
      throw error;
    }
  });
}
