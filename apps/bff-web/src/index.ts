import { loadConfig } from "@resort/core";
import { instrumentFetch, logger, serviceNameFromEnv } from "@resort/observability";
import { initTelemetry } from "@resort/observability/telemetry";

const config = loadConfig();

const telemetry = initTelemetry({
  endpoint: config.OTEL_EXPORTER_OTLP_ENDPOINT,
  serviceName: serviceNameFromEnv("bff-web"),
});

/**
 * Import the app only after the SDK started: OTel patches `node:http` when it
 * is first loaded, and this is the one process-wide entry point we control.
 * It also keeps `OTEL_EXPORTER_OTLP_ENDPOINT` unset genuinely free.
 */
const [{ createApp }, { serve }] = await Promise.all([
  import("./app.js"),
  import("@hono/node-server"),
]);

const app = createApp();
const fetch = instrumentFetch((request) => app.fetch(request), { serviceName: telemetry.serviceName });

const server = serve({ fetch, port: config.BFF_WEB_PORT }, (info) => {
  logger.info({ port: info.port, telemetry: telemetry.enabled }, "bff-web listening");
});

let closing = false;
async function shutdown(signal: string): Promise<void> {
  if (closing) return;
  closing = true;
  logger.info({ signal }, "bff-web shutting down");
  server.close(() => {
    void telemetry.shutdown().finally(() => process.exit(0));
  });
}

process.once("SIGINT", () => void shutdown("SIGINT"));
process.once("SIGTERM", () => void shutdown("SIGTERM"));
