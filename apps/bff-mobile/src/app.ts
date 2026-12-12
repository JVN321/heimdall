import { CORE_VERSION } from "@resort/core";
import { Hono } from "hono";

/**
 * Mobile/staff BFF: bearer auth, lean REST, OpenAPI 3.1.
 * P0 exposes health only; openapi + delta sync land in P3.
 */
export function createApp(): Hono {
  const app = new Hono();

  app.get("/healthz", (c) =>
    c.json({
      status: "ok",
      service: "bff-mobile",
      version: CORE_VERSION,
      caps: { openapi: false, deltaSync: false },
    }),
  );

  app.get("/api/v1/health", (c) =>
    c.json({ status: "ok", api: "v1", version: CORE_VERSION }),
  );

  app.all("/docs", (c) => c.text("OpenAPI + Scalar docs are wired in P3", 501));

  return app;
}
