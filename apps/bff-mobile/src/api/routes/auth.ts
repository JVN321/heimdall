import { createRoute } from "@hono/zod-openapi";
import { authenticate, signSession } from "@resort/core";

import { errorBody } from "../errors.js";
import {
  errorSchema,
  jsonContent,
  loginRequestSchema,
  loginResponseSchema,
  meResponseSchema,
} from "../schemas.js";
import type { AppDeps, AppType } from "../types.js";

/** Mobile sessions are short-lived bearer tokens; re-login is cheap. */
const SESSION_TTL_SECONDS = 12 * 60 * 60;

const loginRoute = createRoute({
  method: "post",
  path: "/api/v1/auth/login",
  tags: ["Auth"],
  summary: "Exchange email + password for a bearer token",
  request: {
    body: {
      content: { "application/json": { schema: loginRequestSchema } },
      required: true,
    },
  },
  responses: {
    200: jsonContent(loginResponseSchema, "Session token and the authenticated account"),
    400: jsonContent(errorSchema, "Malformed request body"),
    401: jsonContent(errorSchema, "Invalid email or password"),
  },
});

const meRoute = createRoute({
  method: "get",
  path: "/api/v1/me",
  tags: ["Auth"],
  summary: "The authenticated account",
  security: [{ bearerAuth: [] }],
  responses: {
    200: jsonContent(meResponseSchema, "Account resolved from the bearer token"),
    401: jsonContent(errorSchema, "Missing or invalid bearer token"),
  },
});

export function registerAuthRoutes(app: AppType, deps: AppDeps): void {
  app.openapi(loginRoute, async (c) => {
    const { email, password } = c.req.valid("json");
    const account = await authenticate(deps.db, email, password);
    if (!account) {
      return c.json(errorBody("unauthorized", "Invalid email or password"), 401);
    }

    const token = signSession(
      {
        accountId: account.id,
        role: account.role,
        propertyId: account.propertyId,
        exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
      },
      deps.sessionSecret,
    );

    return c.json({ token, account }, 200);
  });

  app.openapi(meRoute, (c) => c.json({ account: c.get("account") }, 200));
}
