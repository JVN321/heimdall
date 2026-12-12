import type { AppConfig, AuthenticatedAccount, Db } from "@resort/core";
import { findAccount, schema, verifySession } from "@resort/core";
import DataLoader from "dataloader";
import { eq, inArray } from "drizzle-orm";

export const SESSION_COOKIE_NAME = "session";

export type PropertyRecord = {
  id: string;
  slug: string;
  name: string;
  occupancyPct: number | null;
};

/** Per-request server context handed to Yoga from the Hono handler. */
export type YogaServerContext = {
  db: Db;
  config: AppConfig;
  requestId: string;
  /** Mutable list so resolvers can attach Set-Cookie values to the response. */
  cookies: string[];
};

export type GraphQLContext = YogaServerContext & {
  account: AuthenticatedAccount | null;
  propertyLoader: DataLoader<string, PropertyRecord | null>;
  idempotencyKey: string | null;
};

/**
 * One loader per request: property rows are shared by `properties`, `shows`,
 * `perks` and `earnPreview`, but never cached across requests (a CDC-driven
 * occupancy change must be visible on the next request).
 */
export function createPropertyLoader(db: Db): DataLoader<string, PropertyRecord | null> {
  return new DataLoader<string, PropertyRecord | null>(async (ids) => {
    const rows = await db
      .select({
        id: schema.properties.id,
        slug: schema.properties.slug,
        name: schema.properties.name,
        occupancyPct: schema.propertyMetrics.occupancyPct,
      })
      .from(schema.properties)
      .leftJoin(schema.propertyMetrics, eq(schema.propertyMetrics.propertyId, schema.properties.id))
      .where(inArray(schema.properties.id, [...ids]));

    const byId = new Map(rows.map((row) => [row.id, row]));
    return ids.map((id) => byId.get(id) ?? null);
  });
}

function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return null;
}

/** Native clients cannot rely on a cross-site cookie, so they send a bearer. */
function readBearer(header: string | null): string | null {
  if (!header) return null;
  const [scheme, ...rest] = header.trim().split(/\s+/);
  if (scheme?.toLowerCase() !== "bearer") return null;
  return rest.join(" ").length > 0 ? rest.join(" ") : null;
}

/**
 * The session token only contributes an account id. Role and property scope
 * are re-read from Postgres, so a stale or forged claim can never escalate.
 * The signed token is accepted from the HttpOnly cookie (browser) or the
 * Authorization header (bundled native client) — never trusted for role.
 */
export async function buildGraphQLContext(
  server: YogaServerContext,
  request: Request,
): Promise<GraphQLContext> {
  const token =
    readBearer(request.headers.get("authorization")) ??
    readCookie(request.headers.get("cookie"), SESSION_COOKIE_NAME);
  const claims = token ? verifySession(token, server.config.SESSION_SECRET) : null;
  const account = claims ? await findAccount(server.db, claims.accountId) : null;

  return {
    ...server,
    account,
    propertyLoader: createPropertyLoader(server.db),
    idempotencyKey: request.headers.get("idempotency-key"),
  };
}
