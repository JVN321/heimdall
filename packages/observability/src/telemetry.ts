import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { HttpInstrumentation } from "@opentelemetry/instrumentation-http";
import { NodeSDK } from "@opentelemetry/sdk-node";

export type TelemetryOptions = {
  /** OTLP/HTTP base, e.g. http://localhost:4318. Unset = tracing stays off. */
  endpoint?: string;
  serviceName: string;
};

let sdk: NodeSDK | undefined;

/**
 * Must run before the app imports instrumented libraries (use `tsx --import`).
 * Returns undefined when no collector is configured, so local dev has zero cost.
 */
export function initTelemetry(options: TelemetryOptions): NodeSDK | undefined {
  if (!options.endpoint) return undefined;
  if (sdk) return sdk;

  sdk = new NodeSDK({
    traceExporter: new OTLPTraceExporter({ url: `${options.endpoint}/v1/traces` }),
    instrumentations: [new HttpInstrumentation()],
  });

  sdk.start();

  const shutdown = () => {
    void sdk?.shutdown().finally(() => process.exit(0));
  };
  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);

  return sdk;
}

export function serviceNameFromEnv(fallback: string): string {
  return process.env.OTEL_SERVICE_NAME ?? fallback;
}
