import type { MiddlewareHandler } from "hono";
import { findAccount, verifySession } from "@resort/core";

import { errorBody } from "./errors.js";
import type { AppDeps, AppEnv } from "./types.js";

/** Login and liveness are the only unauthenticated API routes. */
const PUBLIC_PATHS = new Set(["/api/v1/auth/login", "/api/v1/health"]);

/**
 * Bearer auth for every /api/v1 route. The token only identifies the account;
 * role and property scope come from Postgres, never from the token payload or
 * the request body (no IDOR via a spoofed role).
 */
export function bearerAuth(deps: AppDeps): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    if (PUBLIC_PATHS.has(c.req.path)) {
      await next();
      return;
    }

    const match = /^Bearer\s+(.+)$/i.exec(c.req.header("authorization") ?? "");
    const token = match?.[1]?.trim();
    if (!token) {
      return c.json(errorBody("unauthorized", "Missing bearer token"), 401);
    }

    const claims = verifySession(token, deps.sessionSecret);
    if (!claims) {
      return c.json(errorBody("unauthorized", "Invalid or expired bearer token"), 401);
    }

    const account = await findAccount(deps.db, claims.accountId);
    if (!account) {
      return c.json(errorBody("unauthorized", "Account is not active"), 401);
    }

    c.set("account", account);
    await next();
  };
}
