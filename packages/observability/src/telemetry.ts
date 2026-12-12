import { OTLPMetricExporter } from "@opentelemetry/exporter-metrics-otlp-http";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { resourceFromAttributes } from "@opentelemetry/resources";
import { PeriodicExportingMetricReader } from "@opentelemetry/sdk-metrics";
import { NodeSDK } from "@opentelemetry/sdk-node";
import { HttpInstrumentation } from "@opentelemetry/instrumentation-http";

import { attachMetricInstruments, initMetrics } from "./metrics.js";

export type TelemetryOptions = {
  /** OTLP/HTTP base, e.g. http://localhost:4318. Unset = telemetry stays off. */
  endpoint?: string;
  serviceName: string;
  /** `deployment.environment` resource attribute. Defaults to "demo". */
  environment?: string;
  serviceVersion?: string;
  /** Metric push interval in ms. 15 s matches a normal Prometheus scrape. */
  metricIntervalMs?: number;
};

export type TelemetryHandle = {
  enabled: boolean;
  serviceName: string;
  endpoint?: string;
  shutdown: () => Promise<void>;
};

let sdk: NodeSDK | undefined;
let handle: TelemetryHandle | undefined;

function trimEndpoint(endpoint: string | undefined): string | undefined {
  const trimmed = endpoint?.trim().replace(/\/+$/, "");
  return trimmed ? trimmed : undefined;
}

/**
 * One SDK per process, started before the app imports instrumented libraries.
 * Without `OTEL_EXPORTER_OTLP_ENDPOINT` no SDK, exporters or timers are created:
 * spans are no-ops and metrics stay in-process for the `/metrics` snapshot.
 */
export function initTelemetry(options: TelemetryOptions): TelemetryHandle {
  if (handle) return handle;

  const endpoint = trimEndpoint(options.endpoint);
  const environment = options.environment ?? process.env.DEPLOYMENT_ENVIRONMENT ?? "demo";
  const serviceVersion = options.serviceVersion ?? process.env.OTEL_SERVICE_VERSION ?? "0.1.0";

  initMetrics({ serviceName: options.serviceName, telemetryEnabled: Boolean(endpoint) });

  if (!endpoint) {
    handle = {
      enabled: false,
      serviceName: options.serviceName,
      shutdown: async () => {
        handle = undefined;
      },
    };
    return handle;
  }

  const resource = resourceFromAttributes({
    "service.name": options.serviceName,
    "service.version": serviceVersion,
    "deployment.environment": environment,
  });

  sdk = new NodeSDK({
    resource,
    traceExporter: new OTLPTraceExporter({ url: `${endpoint}/v1/traces` }),
    metricReaders: [
      new PeriodicExportingMetricReader({
        exporter: new OTLPMetricExporter({ url: `${endpoint}/v1/metrics` }),
        exportIntervalMillis: options.metricIntervalMs ?? 15_000,
        exportTimeoutMillis: 10_000,
      }),
    ],
    instrumentations: [
      new HttpInstrumentation({
        // Scrapes are not application traffic; keeping them out of traces also
        // stops the checker from inflating the span count it verifies.
        ignoreIncomingRequestHook: (request) => request.url === "/metrics",
      }),
    ],
  });

  sdk.start();

  // Instruments must be created after the provider exists, otherwise the
  // metrics API keeps returning the no-op meter (unlike tracers, it has no proxy).
  attachMetricInstruments();

  handle = {
    enabled: true,
    serviceName: options.serviceName,
    endpoint,
    shutdown: async () => {
      await sdk?.shutdown();
      sdk = undefined;
      handle = undefined;
    },
  };
  return handle;
}

export function telemetryHandle(): TelemetryHandle | undefined {
  return handle;
}

/** Re-exported so callers can keep one import for service naming. */
export { serviceNameFromEnv } from "./env.js";
