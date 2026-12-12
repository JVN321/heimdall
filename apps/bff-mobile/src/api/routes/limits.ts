import { createRoute } from "@hono/zod-openapi";
import { getLimits, recordSpend, setLimits } from "@resort/core";

import { toPlayLimitsDto } from "../dto.js";
import { errorBody } from "../errors.js";
import {
  demoSpendRequestSchema,
  demoSpendResponseSchema,
  errorSchema,
  jsonContent,
  playLimitsResponseSchema,
  updateLimitsRequestSchema,
  updateLimitsResponseSchema,
} from "../schemas.js";
import type { AppDeps, AppType } from "../types.js";

const getLimitsRoute = createRoute({
  method: "get",
  path: "/api/v1/limits",
  tags: ["Limits"],
  summary: "Group-wide play limits for the authenticated member",
  security: [{ bearerAuth: [] }],
  responses: {
    200: jsonContent(playLimitsResponseSchema, "Current limits, or null when never configured"),
    401: jsonContent(errorSchema, "Missing or invalid bearer token"),
  },
});

const putLimitsRoute = createRoute({
  method: "put",
  path: "/api/v1/limits",
  tags: ["Limits"],
  summary: "Set or clear the daily cap and session reminder",
  description:
    "Limits are group-wide by design: a cap hit at one property blocks top-ups at every property.",
  security: [{ bearerAuth: [] }],
  request: {
    body: {
      content: { "application/json": { schema: updateLimitsRequestSchema } },
      required: true,
    },
  },
  responses: {
    200: jsonContent(updateLimitsResponseSchema, "Updated limits"),
    400: jsonContent(errorSchema, "Invalid request body"),
    401: jsonContent(errorSchema, "Missing or invalid bearer token"),
  },
});

const demoSpendRoute = createRoute({
  method: "post",
  path: "/api/v1/demo/spend",
  tags: ["Demo"],
  summary: "Demo-only: record floor spend and trip the cap lock",
  description:
    "Stands in for the legacy cage/PMS spend feed. Not for production traffic: it mutates the caller's spent-today meter and may lock the account.",
  security: [{ bearerAuth: [] }],
  request: {
    body: {
      content: { "application/json": { schema: demoSpendRequestSchema } },
      required: true,
    },
  },
  responses: {
    200: jsonContent(demoSpendResponseSchema, "Updated limits and whether the cap locked now"),
    400: jsonContent(errorSchema, "Invalid request body"),
    401: jsonContent(errorSchema, "Missing or invalid bearer token"),
    409: jsonContent(errorSchema, "No limits row to update"),
  },
});

export function registerLimitsRoutes(app: AppType, deps: AppDeps): void {
  app.openapi(getLimitsRoute, async (c) => {
    const account = c.get("account");
    const limits = await getLimits(deps.db, account.id);
    return c.json({ limits: limits ? toPlayLimitsDto(limits) : null }, 200);
  });

  app.openapi(putLimitsRoute, async (c) => {
    const account = c.get("account");
    const input = c.req.valid("json");
    const limits = await setLimits(deps.db, account.id, input);
    return c.json({ limits: toPlayLimitsDto(limits) }, 200);
  });

  app.openapi(demoSpendRoute, async (c) => {
    const account = c.get("account");
    const { amountCents } = c.req.valid("json");

    try {
      const result = await recordSpend(deps.db, account.id, amountCents);
      return c.json({ limits: toPlayLimitsDto(result.limits), lockedNow: result.lockedNow }, 200);
    } catch (error) {
      if (error instanceof Error && error.message.startsWith("No play limits row")) {
        return c.json(
          errorBody("invalid_state", "No play limits configured for this account"),
          409,
        );
      }
      throw error;
    }
  });
}
