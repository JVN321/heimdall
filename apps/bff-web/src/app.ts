import { CORE_VERSION } from "@resort/core";
import { Hono } from "hono";

import { requestContext, type RequestVars } from "./middleware/request-context.js";

/**
 * Web BFF: cookie auth, GraphQL aggregation, SSE.
 * P0 exposes health only; GraphQL/Pothos lands in P3 and SSE in P4.
 */
export function createApp(): Hono<{ Variables: RequestVars }> {
  const app = new Hono<{ Variables: RequestVars }>();

  app.use("*", requestContext);

  app.get("/healthz", (c) =>
    c.json({
      status: "ok",
      service: "bff-web",
      version: CORE_VERSION,
      caps: { graphql: false, sse: false },
    }),
  );

  app.all("/graphql", (c) =>
    c.json({ error: { code: "not_implemented", message: "GraphQL is wired in P3" } }, 501),
  );

  app.get("/events", (c) => c.text("SSE fan-out is wired in P4", 501));

  return app;
}
