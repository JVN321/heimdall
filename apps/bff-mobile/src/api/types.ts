import type { OpenAPIHono } from "@hono/zod-openapi";
import type { AuthenticatedAccount, Db } from "@resort/core";

/**
 * The account is always re-read from Postgres per request (see bearerAuth), so
 * a suspended account or a changed role takes effect on the next call instead
 * of waiting for the token to expire.
 */
export type AppVars = { account: AuthenticatedAccount };

export type AppEnv = { Variables: AppVars };

export type AppDeps = {
  db: Db;
  sessionSecret: string;
  /** Shared key for the legacy cage ingress; defaults to LEGACY_INGEST_KEY or the demo key. */
  legacyIngestKey?: string;
};

export type AppType = OpenAPIHono<AppEnv>;
