import { createHash, timingSafeEqual } from "node:crypto";

import { createRoute } from "@hono/zod-openapi";
import {
  DEFAULT_LEGACY_INGEST_KEY,
  GamePlayConflictError,
  GamePlayInProgressError,
  GamePlayMemberNotFoundError,
  GamePlayPropertyNotFoundError,
  PlayBlockedError,
  newGamePlayKey,
  recordGamePlay,
} from "@resort/core";

import { errorBody } from "../errors.js";
import type { ErrorBody } from "../errors.js";
import {
  errorSchema,
  jsonContent,
  legacyGamePlayRequestSchema,
  legacyGamePlayResponseSchema,
  legacyHeadersSchema,
} from "../schemas.js";
import type { AppDeps, AppType } from "../types.js";

const legacyGamePlayRoute = createRoute({
  method: "post",
  path: "/api/v1/legacy/game-play",
  tags: ["Legacy"],
  summary: "Legacy cage game-play ingress",
  description:
    "Authenticated by x-legacy-key, not a bearer session. One transaction records the stake against the " +
    "member's group-wide play limits, credits GAMING points (default 1 coin per ₹1) and writes " +
    "wallet.credited plus a game.play outbox marker. Replays with the same x-idempotency-key return " +
    "the stored response and never double-credit.",
  request: {
    headers: legacyHeadersSchema,
    body: {
      content: { "application/json": { schema: legacyGamePlayRequestSchema } },
      required: true,
    },
  },
  responses: {
    200: jsonContent(
      legacyGamePlayResponseSchema,
      "Points credited plus the member's live limit snapshot",
    ),
    400: jsonContent(errorSchema, "Invalid body, stake or points"),
    401: jsonContent(errorSchema, "Missing or invalid legacy ingest key"),
    404: jsonContent(errorSchema, "Unknown member or property"),
    409: jsonContent(errorSchema, "Play blocked by the daily cap/lock, or idempotency conflict"),
  },
});

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

/**
 * Constant-time comparison over fixed-size digests so a wrong key leaks neither
 * its length nor the expected value through response timing.
 */
function matchesLegacyKey(provided: string | undefined, expected: string): boolean {
  if (!provided) return false;
  return timingSafeEqual(digest(provided), digest(expected));
}

type LegacyFailureStatus = 400 | 404 | 409;

function mapLegacyError(error: unknown): { status: LegacyFailureStatus; body: ErrorBody } | null {
  if (error instanceof GamePlayMemberNotFoundError) {
    return { status: 404, body: errorBody("not_found", error.message) };
  }
  if (error instanceof GamePlayPropertyNotFoundError) {
    return { status: 404, body: errorBody("not_found", error.message) };
  }
  if (error instanceof PlayBlockedError) {
    return { status: 409, body: errorBody("invalid_state", error.message) };
  }
  if (error instanceof GamePlayConflictError || error instanceof GamePlayInProgressError) {
    return { status: 409, body: errorBody("invalid_state", error.message) };
  }
  if (error instanceof RangeError) {
    return { status: 400, body: errorBody("validation_error", error.message) };
  }
  return null;
}

export function registerLegacyRoutes(app: AppType, deps: AppDeps): void {
  const expectedKey =
    deps.legacyIngestKey ?? process.env.LEGACY_INGEST_KEY ?? DEFAULT_LEGACY_INGEST_KEY;

  app.openapi(legacyGamePlayRoute, async (c) => {
    const headers = c.req.valid("header");
    if (!matchesLegacyKey(headers["x-legacy-key"], expectedKey)) {
      return c.json(errorBody("unauthorized", "Missing or invalid x-legacy-key header"), 401);
    }

    const input = c.req.valid("json");
    // The legacy terminal may send the retry key as a header or in the body;
    // without one every call is a distinct play and gets a fresh key.
    const idempotencyKey = headers["x-idempotency-key"] ?? input.idempotencyKey ?? newGamePlayKey();

    try {
      const result = await recordGamePlay(deps.db, { ...input, idempotencyKey });
      return c.json(result, 200);
    } catch (error) {
      const failure = mapLegacyError(error);
      if (!failure) throw error;
      return c.json(failure.body, failure.status);
    }
  });
}
