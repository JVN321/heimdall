import { createDb, loadConfig } from "@resort/core";
import { instrumentFetch, logger, serviceNameFromEnv } from "@resort/observability";
import { initTelemetry } from "@resort/observability/telemetry";

const config = loadConfig();

const telemetry = initTelemetry({
  endpoint: config.OTEL_EXPORTER_OTLP_ENDPOINT,
  serviceName: serviceNameFromEnv("bff-mobile"),
});

/** Imported after the SDK so OTel can patch `node:http` before Hono loads it. */
const [{ createApp }, { serve }] = await Promise.all([
  import("./app.js"),
  import("@hono/node-server"),
]);

const { db, sql } = createDb(config.DATABASE_URL);
const app = createApp({ db, sessionSecret: config.SESSION_SECRET });
const fetch = instrumentFetch((request) => app.fetch(request), { serviceName: telemetry.serviceName });

const server = serve({ fetch, port: config.BFF_MOBILE_PORT }, (info) => {
  logger.info({ port: info.port, telemetry: telemetry.enabled }, "bff-mobile listening");
});

let closing = false;
function shutdown(signal: string): void {
  if (closing) return;
  closing = true;
  logger.info({ signal }, "bff-mobile shutting down");
  server.close(() => {
    void sql.end().finally(() => {
      void telemetry.shutdown().finally(() => process.exit(0));
    });
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
