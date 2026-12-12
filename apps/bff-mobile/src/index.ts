import { serve } from "@hono/node-server";
import { loadConfig } from "@resort/core";
import { initTelemetry, logger, serviceNameFromEnv } from "@resort/observability";

import { createApp } from "./app.js";

const config = loadConfig();

initTelemetry({
  endpoint: config.OTEL_EXPORTER_OTLP_ENDPOINT,
  serviceName: serviceNameFromEnv("bff-mobile"),
});

serve({ fetch: createApp().fetch, port: config.BFF_MOBILE_PORT }, (info) => {
  logger.info({ port: info.port }, "bff-mobile listening");
});
