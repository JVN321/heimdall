import { serve } from "@hono/node-server";
import { createDb, loadConfig } from "@resort/core";
import { initTelemetry, logger, serviceNameFromEnv } from "@resort/observability";

import { createApp } from "./app.js";

const config = loadConfig();
const { db, sql } = createDb(config.DATABASE_URL);

initTelemetry({
  endpoint: config.OTEL_EXPORTER_OTLP_ENDPOINT,
  serviceName: serviceNameFromEnv("bff-mobile"),
});

const app = createApp({ db, sessionSecret: config.SESSION_SECRET });

const server = serve({ fetch: app.fetch, port: config.BFF_MOBILE_PORT }, (info) => {
  logger.info({ port: info.port }, "bff-mobile listening");
});

function shutdown(signal: string): void {
  logger.info({ signal }, "bff-mobile shutting down");
  server.close(() => {
    void sql.end();
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
