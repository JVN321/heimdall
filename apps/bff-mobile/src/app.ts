import { CORE_VERSION } from "@resort/core";
import { OpenAPIHono } from "@hono/zod-openapi";
import { HTTPException } from "hono/http-exception";
import { apiReference } from "@scalar/hono-api-reference";

import { bearerAuth } from "./api/auth.js";
import { errorBody, validationHook } from "./api/errors.js";
import { registerAuthRoutes } from "./api/routes/auth.js";
import { registerCatalogRoutes } from "./api/routes/catalog.js";
import { registerLimitsRoutes } from "./api/routes/limits.js";
import { registerLoyaltyRoutes } from "./api/routes/loyalty.js";
import { registerReservationRoutes } from "./api/routes/reservations.js";
import { registerStaffRoutes } from "./api/routes/staff.js";
import type { AppDeps, AppEnv, AppType } from "./api/types.js";

/**
 * Mobile/staff BFF: bearer auth, lean REST, OpenAPI 3.1 + Scalar.
 * All business writes go through packages/core; this file only composes them.
 */
export function createApp(deps: AppDeps): AppType {
  const app = new OpenAPIHono<AppEnv>({ defaultHook: validationHook });

  app.openAPIRegistry.registerComponent("securitySchemes", "bearerAuth", {
    type: "http",
    scheme: "bearer",
    bearerFormat: "HMAC-SHA256",
    description: "Session token issued by POST /api/v1/auth/login.",
  });

  // Registered before the routes so every /api/v1 handler sees an account.
  app.use("/api/v1/*", bearerAuth(deps));

  app.get("/healthz", (c) =>
    c.json({
      status: "ok",
      service: "bff-mobile",
      version: CORE_VERSION,
      caps: { openapi: true, deltaSync: false },
    }),
  );

  app.get("/api/v1/health", (c) => c.json({ status: "ok", api: "v1", version: CORE_VERSION }));

  registerAuthRoutes(app, deps);
  registerLoyaltyRoutes(app, deps);
  registerCatalogRoutes(app, deps);
  registerLimitsRoutes(app, deps);
  registerReservationRoutes(app, deps);
  registerStaffRoutes(app, deps);

  app.doc31("/openapi.json", {
    openapi: "3.1.0",
    info: {
      title: "Aurelia Resorts — Mobile & Staff API",
      version: CORE_VERSION,
      description:
        "Bearer-authenticated REST for the Capacitor guest app and staff QR check-in. " +
        "Writes are idempotent and points math is shared with the web GraphQL BFF via packages/core.",
    },
    tags: [
      { name: "Auth", description: "Session tokens" },
      { name: "Loyalty", description: "Wallet, tier and ledger" },
      { name: "Catalog", description: "Properties, earn rules and venues" },
      { name: "Earn", description: "Points quote" },
      { name: "Limits", description: "Responsible-gaming play limits" },
      { name: "Reservations", description: "Booking, check-in and cancellation" },
      { name: "Staff", description: "Front-desk operations" },
      { name: "Demo", description: "Demo-only helpers" },
    ],
  });

  app.get("/docs", apiReference({ url: "/openapi.json" }));

  app.notFound((c) => {
    if (c.req.path.startsWith("/api/")) {
      return c.json(errorBody("not_found", `No route for ${c.req.method} ${c.req.path}`), 404);
    }
    return c.text("Not Found", 404);
  });

  app.onError((error, c) => {
    // The JSON parse inside the validator throws before the Zod hook runs;
    // translate those transport-level 4xx into the same structured shape.
    if (error instanceof HTTPException && error.status < 500) {
      return c.json(errorBody("validation_error", error.message), error.status);
    }
    console.error("bff-mobile unhandled error", error);
    return c.json(errorBody("internal_error", "Unexpected server error"), 500);
  });

  return app;
}
