import type { AppConfig, Db } from "@resort/core";
import { CORE_VERSION, createDb, loadConfig } from "@resort/core";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { createYoga } from "graphql-yoga";

import type { GraphQLContext, YogaServerContext } from "./graphql/context.js";
import { buildGraphQLContext } from "./graphql/context.js";
import type { PersistedQueryMode } from "./graphql/persisted-queries.js";
import { persistedQueriesPlugin } from "./graphql/persisted-queries.js";
import { graphqlSchema } from "./graphql/schema.js";
import { requestContext, type RequestVars } from "./middleware/request-context.js";

export type CreateAppOptions = {
  /** Tests inject one pool so they can close it; production gets its own. */
  db?: Db;
  config?: AppConfig;
  persistedQueries?: PersistedQueryMode;
};

/**
 * Web BFF: cookie auth + GraphQL at /graphql, health at /healthz.
 * SSE /events is still owned by P4.
 */
export function createApp(options: CreateAppOptions = {}): Hono<{ Variables: RequestVars }> {
  const config = options.config ?? loadConfig();
  const database = options.db ? { db: options.db } : createDb(config.DATABASE_URL);
  const db = database.db;

  const persistedQueries =
    options.persistedQueries ?? (process.env.PERSISTED_QUERIES === "strict" ? "strict" : "off");

  const yoga = createYoga<YogaServerContext, GraphQLContext>({
    schema: graphqlSchema,
    graphqlEndpoint: "/graphql",
    graphiql: config.NODE_ENV !== "production",
    landingPage: false,
    logging: false,
    maskedErrors: config.NODE_ENV === "production",
    plugins: [persistedQueriesPlugin(persistedQueries)],
    context: ({ db: requestDb, config: requestConfig, requestId, cookies, request }) =>
      buildGraphQLContext({ db: requestDb, config: requestConfig, requestId, cookies }, request),
  });

  const app = new Hono<{ Variables: RequestVars }>();

  /**
   * The browser is same-origin, but the bundled Android WebView is not
   * (`https://localhost` → `http://10.0.2.2:4001`). Reflect the caller's origin
   * so the native client can send a bearer token and the same GraphQL schema.
   * The demo has no cookie-based CSRF surface across origins because native
   * uses the Authorization header instead.
   */
  app.use(
    "*",
    cors({
      origin: (origin) => origin ?? "*",
      allowMethods: ["GET", "POST", "OPTIONS"],
      allowHeaders: ["content-type", "authorization", "idempotency-key", "accept"],
      exposeHeaders: ["content-type"],
      credentials: true,
      maxAge: 86400,
    }),
  );

  app.use("*", requestContext);

  app.get("/healthz", (c) =>
    c.json({
      status: "ok",
      service: "bff-web",
      version: CORE_VERSION,
      caps: { graphql: true, sse: false, cache: config.CACHE_ENABLED },
    }),
  );

  app.all("/graphql", async (c) => {
    const cookies: string[] = [];
    const response = await yoga.fetch(c.req.raw, {
      db,
      config,
      requestId: c.get("requestId"),
      cookies,
    });

    // Login/logout resolvers push Set-Cookie values here; Yoga's response is
    // immutable, so rebuild it with the extra headers.
    if (cookies.length === 0) return response;
    const headers = new Headers(response.headers);
    for (const cookie of cookies) headers.append("set-cookie", cookie);
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  });

  app.get("/events", (c) => c.text("SSE fan-out is wired in P4", 501));

  return app;
}
