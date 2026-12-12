import { metrics } from "@opentelemetry/api";
import type { Attributes, Counter, Gauge, Histogram, Meter } from "@opentelemetry/api";

/**
 * Metric names are the contract with `infra/grafana/**` and
 * `scripts/observe-check.mjs`. Changing one means changing those too.
 */
export const METRIC_NAMES = {
  httpDuration: "http.server.duration",
  httpRequests: "http.server.requests",
  walletPointsCredited: "wallet.points.credited",
  reservations: "booking.reservations",
  limitLockEvents: "limit.lock.events",
  cacheHit: "cache.hit",
  cacheMiss: "cache.miss",
  sseClients: "sse.clients",
  kafkaConsumed: "kafka.messages.consumed",
  kafkaEventAge: "kafka.event.age",
} as const;

export type MetricName = (typeof METRIC_NAMES)[keyof typeof METRIC_NAMES];

/** Prometheus translation of the OTel names — used by the checker and docs. */
export const PROMETHEUS_NAMES: Record<MetricName, readonly string[]> = {
  "http.server.duration": ["http_server_duration_milliseconds_bucket"],
  "http.server.requests": ["http_server_requests_total"],
  "wallet.points.credited": ["wallet_points_credited_total"],
  "booking.reservations": ["booking_reservations_total"],
  "limit.lock.events": ["limit_lock_events_total"],
  "cache.hit": ["cache_hit_total"],
  "cache.miss": ["cache_miss_total"],
  "sse.clients": ["sse_clients"],
  "kafka.messages.consumed": ["kafka_messages_consumed_total"],
  "kafka.event.age": ["kafka_event_age_seconds"],
};

type Instruments = {
  httpDuration: Histogram;
  httpRequests: Counter;
  walletPointsCredited: Counter;
  reservations: Counter;
  limitLockEvents: Counter;
  cacheHit: Counter;
  cacheMiss: Counter;
  sseClients: Gauge;
  kafkaConsumed: Counter;
  kafkaEventAge: Gauge;
};

type HistogramState = { count: number; sum: number; max: number };

export type HttpSummary = {
  count: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  maxMs: number;
};

export type MetricsSnapshot = {
  service: string;
  telemetryEnabled: boolean;
  startedAt: string;
  uptimeSeconds: number;
  counters: Record<string, number>;
  gauges: Record<string, number>;
  /** name -> "attr=value,…" -> value. Capped so a rogue label cannot grow memory. */
  labels: Record<string, Record<string, number>>;
  http: HttpSummary;
};

const LABEL_CAP = 200;
const SAMPLE_CAP = 1024;

type MetricsState = {
  service: string;
  telemetryEnabled: boolean;
  startedAt: number;
  instruments: Instruments | null;
  counters: Map<string, number>;
  gauges: Map<string, number>;
  labels: Map<string, Map<string, number>>;
  histogram: HistogramState;
  samples: number[];
  sampleIndex: number;
};

let state: MetricsState | null = null;

/**
 * Called by `initTelemetry` exactly once. Counters are always kept locally so
 * `/metrics` answers even when no collector is configured. Instruments are
 * attached separately, *after* the SDK starts: the OTel metrics API does not
 * proxy meters, so instruments created before the provider exists are no-ops
 * forever.
 */
export function initMetrics(options: { serviceName: string; telemetryEnabled: boolean }): void {
  state = {
    service: options.serviceName,
    telemetryEnabled: options.telemetryEnabled,
    startedAt: Date.now(),
    instruments: null,
    counters: new Map(),
    gauges: new Map(),
    labels: new Map(),
    histogram: { count: 0, sum: 0, max: 0 },
    samples: [],
    sampleIndex: 0,
  };
}

/** Bind the instruments to the global provider; only valid after `sdk.start()`. */
export function attachMetricInstruments(): void {
  if (!state) return;
  state.instruments = createInstruments();
}

function createInstruments(): Instruments {
  const meter: Meter = metrics.getMeter("heimdall", process.env.OTEL_SERVICE_VERSION ?? "0.1.0");
  return {
    httpDuration: meter.createHistogram(METRIC_NAMES.httpDuration, {
      description: "HTTP server request duration",
      unit: "ms",
    }),
    httpRequests: meter.createCounter(METRIC_NAMES.httpRequests, {
      description: "HTTP server requests by method, route and status",
      unit: "1",
    }),
    walletPointsCredited: meter.createCounter(METRIC_NAMES.walletPointsCredited, {
      description: "Loyalty points credited to wallets, from the wallet.credited event",
      unit: "1",
    }),
    reservations: meter.createCounter(METRIC_NAMES.reservations, {
      description: "Reservation lifecycle events",
      unit: "1",
    }),
    limitLockEvents: meter.createCounter(METRIC_NAMES.limitLockEvents, {
      description: "Responsible-gaming limit events (updated/locked)",
      unit: "1",
    }),
    cacheHit: meter.createCounter(METRIC_NAMES.cacheHit, {
      description: "Read-through cache hits",
      unit: "1",
    }),
    cacheMiss: meter.createCounter(METRIC_NAMES.cacheMiss, {
      description: "Read-through cache misses",
      unit: "1",
    }),
    sseClients: meter.createGauge(METRIC_NAMES.sseClients, {
      description: "Open server-sent-events connections",
      // `{client}` keeps the Prometheus name `sse_clients`; unit "1" would be
      // translated to a `_ratio` suffix by the OTLP receiver.
      unit: "{client}",
    }),
    kafkaConsumed: meter.createCounter(METRIC_NAMES.kafkaConsumed, {
      description: "Domain events consumed from Kafka",
      unit: "1",
    }),
    kafkaEventAge: meter.createGauge(METRIC_NAMES.kafkaEventAge, {
      description: "Age of the newest consumed domain event",
      unit: "s",
    }),
  };
}

function count(name: string, attributes?: Attributes, amount = 1): void {
  if (!state) return;
  state.counters.set(name, (state.counters.get(name) ?? 0) + amount);
  if (!attributes) return;
  const key = labelKey(attributes);
  if (!key) return;
  let byLabel = state.labels.get(name);
  if (!byLabel) {
    if (state.labels.size >= LABEL_CAP) return;
    byLabel = new Map();
    state.labels.set(name, byLabel);
  }
  if (byLabel.size >= LABEL_CAP && !byLabel.has(key)) return;
  byLabel.set(key, (byLabel.get(key) ?? 0) + amount);
}

function labelKey(attributes: Attributes): string {
  return Object.entries(attributes)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => `${key}=${String(value)}`)
    .sort()
    .join(",");
}

/** Attribute keys stay low-cardinality; never pass account ids or free text. */
export function recordHttpRequest(input: {
  method: string;
  route: string;
  status: number;
  durationMs: number;
}): void {
  if (!state) return;
  const duration = Number.isFinite(input.durationMs) ? Math.max(0, input.durationMs) : 0;
  state.histogram.count += 1;
  state.histogram.sum += duration;
  state.histogram.max = Math.max(state.histogram.max, duration);
  state.samples[state.sampleIndex] = duration;
  state.sampleIndex = (state.sampleIndex + 1) % SAMPLE_CAP;

  const attrs: Attributes = {
    "http.request.method": input.method,
    "http.route": input.route,
    "http.response.status_code": input.status,
  };
  count(METRIC_NAMES.httpRequests, attrs);
  state.instruments?.httpRequests.add(1, attrs);
  const durationAttrs: Attributes = {
    "http.request.method": input.method,
    "http.route": input.route,
  };
  state.instruments?.httpDuration.record(duration, durationAttrs);
}

export function recordWalletCredit(points: number, source: string): void {
  if (!state || !Number.isFinite(points) || points <= 0) return;
  const attrs: Attributes = { "wallet.source": source };
  count(METRIC_NAMES.walletPointsCredited, attrs, points);
  state.instruments?.walletPointsCredited.add(points, attrs);
}

export type ReservationStatus = "created" | "checked_in" | "cancelled";

export function recordReservation(status: ReservationStatus, seats: number): void {
  if (!state) return;
  const attrs: Attributes = { "reservation.status": status };
  if (Number.isFinite(seats) && seats > 0) attrs["reservation.seats"] = seats;
  count(METRIC_NAMES.reservations, attrs);
  state.instruments?.reservations.add(1, attrs);
}

export function recordLimitLock(event: "updated" | "locked"): void {
  if (!state) return;
  const attrs: Attributes = { "limit.event": event };
  count(METRIC_NAMES.limitLockEvents, attrs);
  state.instruments?.limitLockEvents.add(1, attrs);
}

export function recordCache(result: "hit" | "miss"): void {
  if (!state) return;
  const name = result === "hit" ? METRIC_NAMES.cacheHit : METRIC_NAMES.cacheMiss;
  count(name);
  if (result === "hit") state.instruments?.cacheHit.add(1);
  else state.instruments?.cacheMiss.add(1);
}

export function setSseClients(clients: number): void {
  if (!state) return;
  const value = Math.max(0, Math.trunc(clients));
  state.gauges.set(METRIC_NAMES.sseClients, value);
  state.instruments?.sseClients.record(value);
}

export function recordKafkaConsume(input: {
  topic: string;
  groupId: string;
  durationMs: number;
  eventAgeSeconds: number;
}): void {
  if (!state) return;
  const attrs: Attributes = { "messaging.destination.name": input.topic, "messaging.consumer.group.name": input.groupId };
  count(METRIC_NAMES.kafkaConsumed, attrs);
  state.instruments?.kafkaConsumed.add(1, attrs);
  if (Number.isFinite(input.eventAgeSeconds)) {
    const age = Math.max(0, input.eventAgeSeconds);
    state.gauges.set(METRIC_NAMES.kafkaEventAge, Math.round(age));
    state.instruments?.kafkaEventAge.record(age, { "messaging.consumer.group.name": input.groupId });
  }
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[index] ?? 0;
}

export function httpSummary(): HttpSummary {
  const samples = state ? state.samples.filter((value) => Number.isFinite(value)) : [];
  if (samples.length === 0) return { count: 0, p50Ms: 0, p95Ms: 0, p99Ms: 0, maxMs: 0 };
  const sorted = [...samples].sort((a, b) => a - b);
  return {
    count: state?.histogram.count ?? sorted.length,
    p50Ms: Math.round(percentile(sorted, 50) * 100) / 100,
    p95Ms: Math.round(percentile(sorted, 95) * 100) / 100,
    p99Ms: Math.round(percentile(sorted, 99) * 100) / 100,
    maxMs: Math.round((state?.histogram.max ?? sorted[sorted.length - 1] ?? 0) * 100) / 100,
  };
}

export function metricsSnapshot(): MetricsSnapshot {
  const now = Date.now();
  return {
    service: state?.service ?? "unknown",
    telemetryEnabled: state?.telemetryEnabled ?? false,
    startedAt: new Date(state?.startedAt ?? now).toISOString(),
    uptimeSeconds: state ? Math.round((now - state.startedAt) / 1000) : 0,
    counters: Object.fromEntries(state?.counters ?? []),
    gauges: Object.fromEntries(state?.gauges ?? []),
    labels: Object.fromEntries(
      [...(state?.labels ?? [])].map(([name, values]) => [name, Object.fromEntries(values)]),
    ),
    http: httpSummary(),
  };
}

export function metricsInitialized(): boolean {
  return state !== null;
}

/** Tests only: forget all metric state so one file cannot leak into another. */
export function resetMetrics(): void {
  state = null;
}
