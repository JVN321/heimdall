import { serve } from "@hono/node-server";
import { loadConfig } from "@resort/core";
import { initTelemetry, logger, serviceNameFromEnv } from "@resort/observability";

import { createApp } from "./app.js";

const config = loadConfig();

initTelemetry({
  endpoint: config.OTEL_EXPORTER_OTLP_ENDPOINT,
  serviceName: serviceNameFromEnv("bff-web"),
});

const app = createApp();

serve({ fetch: app.fetch, port: config.BFF_WEB_PORT }, (info) => {
  logger.info({ port: info.port }, "bff-web listening");
});
