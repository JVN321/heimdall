import type { AppConfig, AuthenticatedAccount, Db, PropertyWithRates } from "@resort/core";
import { findAccount, readPropertyWithRates, verifySession } from "@resort/core";
import DataLoader from "dataloader";

export const SESSION_COOKIE_NAME = "session";

export type PropertyRecord = PropertyWithRates;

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
 * One loader per request: property records (with their live earn rates) are
 * shared by `properties`, `shows`, `perks`, `earnPreview` and the analytics
 * surfaces, but never cached across requests (a CDC-driven occupancy change
 * must be visible on the next request).
 */
export function createPropertyLoader(db: Db): DataLoader<string, PropertyRecord | null> {
  return new DataLoader<string, PropertyRecord | null>(async (ids) => {
    const records = await Promise.all(ids.map((id) => readPropertyWithRates(db, id)));
    return ids.map((_id, index) => records[index] ?? null);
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
