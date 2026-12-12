import { initTelemetry } from "@resort/observability/telemetry";

/** Service name for the whole consumer process; one deployment = one service. */
export const WORKER_SERVICE_NAME = process.env.OTEL_SERVICE_NAME ?? "workers";

/**
 * Imported first by `main.ts`. With no endpoint the SDK is never constructed;
 * with one, Kafka-consumer spans and business counters start flowing to OTLP.
 */
export const telemetry = initTelemetry({
  endpoint: process.env.OTEL_EXPORTER_OTLP_ENDPOINT,
  serviceName: WORKER_SERVICE_NAME,
  environment: process.env.DEPLOYMENT_ENVIRONMENT ?? "demo",
});
