/**
 * The OTel SDK is only loaded through `@resort/observability/telemetry`.
 * Everything exported here uses the API package alone, so importing a span or
 * metric helper never pulls an exporter into a process that has tracing off.
 */
export { childLogger, logger } from "./logger.js";
export type { LogContext } from "./logger.js";
export { serviceNameFromEnv } from "./env.js";
export { instrumentFetch, routeForPath } from "./http.js";
export type { FetchHandler, InstrumentFetchOptions } from "./http.js";
export {
  currentTraceId,
  injectTraceparent,
  linkFromTraceparent,
  parseTraceparent,
  startManualSpan,
  tracer,
  withSpan,
} from "./spans.js";
export type { SpanConfig, SpanKindName } from "./spans.js";
export { recordDomainEvent } from "./events.js";
export type { DomainEventLike } from "./events.js";
export {
  METRIC_NAMES,
  PROMETHEUS_NAMES,
  attachMetricInstruments,
  httpSummary,
  initMetrics,
  metricsInitialized,
  metricsSnapshot,
  recordCache,
  recordHttpRequest,
  recordKafkaConsume,
  recordLimitLock,
  recordReservation,
  recordWalletCredit,
  resetMetrics,
  setSseClients,
} from "./metrics.js";
export type {
  HttpSummary,
  MetricName,
  MetricsSnapshot,
  ReservationStatus,
} from "./metrics.js";
