#!/usr/bin/env node
/**
 * Observability proof for rubric #8. Read-only: starts nothing, writes nothing.
 *
 * It asks the running otel-lgtm stack (Grafana on :3005) whether the signals
 * this repo claims actually arrived:
 *   - collector + Grafana + Prometheus + Tempo reachability (incl. OTLP ports)
 *   - provisioned datasources, both dashboards and both alert rules
 *   - the expected metric names in Prometheus, with live business values
 *   - HTTP spans in Tempo for bff-web/bff-mobile and worker consumer spans
 *
 * Honest by construction: a missing collector, an empty Tempo or an unwired
 * metric is a FAIL (non-zero exit), never a silent pass. Cache counters are
 * reported as WARN until the cache lane emits them.
 *
 *   node scripts/observe-check.mjs          # human output
 *   node scripts/observe-check.mjs --json   # machine output
 *
 * Env: GRAFANA_URL (default http://localhost:3005), OTLP_HTTP_PORT (4318),
 *      OTLP_GRPC_PORT (4317), GRAFANA_USER/GRAFANA_PASSWORD (optional).
 */
import net from "node:net";

const GRAFANA = (process.env.GRAFANA_URL ?? "http://localhost:3005").replace(/\/+$/, "");
const OTLP_HTTP_PORT = Number(process.env.OTLP_HTTP_PORT ?? 4318);
const OTLP_GRPC_PORT = Number(process.env.OTLP_GRPC_PORT ?? 4317);
const TARGET_HOST = new URL(GRAFANA).hostname;
const SINCE_MINUTES = 15;
const JSON_OUT = process.argv.includes("--json");

const results = [];
function record(status, label, detail = "") {
  results.push({ status, label, detail });
  if (!JSON_OUT) {
    const icon = status === "PASS" ? "\u2714" : status === "WARN" ? "!" : "\u2718";
    console.log(`  ${icon} [${status}] ${label}${detail ? ` — ${detail}` : ""}`);
  }
}

const pass = (label, detail) => record("PASS", label, detail);
const warn = (label, detail) => record("WARN", label, detail);
const fail = (label, detail) => record("FAIL", label, detail);

function authHeaders() {
  const user = process.env.GRAFANA_USER;
  const password = process.env.GRAFANA_PASSWORD;
  if (!user || !password) return {};
  return { authorization: `Basic ${Buffer.from(`${user}:${password}`).toString("base64")}` };
}

async function httpJson(url, timeoutMs = 4000) {
  const response = await fetch(url, { headers: authHeaders(), signal: AbortSignal.timeout(timeoutMs) });
  const text = await response.text();
  let body;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { status: response.status, ok: response.ok, body };
}

function tcpProbe(host, port, timeoutMs = 1500) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port });
    const done = (ok) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.once("connect", () => done(true));
    socket.once("timeout", () => done(false));
    socket.once("error", () => done(false));
  });
}

const REQUIRED_METRICS = [
  { name: "http.server.requests", prom: ["http_server_requests_total"] },
  { name: "http.server.duration", prom: ["http_server_duration_milliseconds_bucket"] },
  { name: "wallet.points.credited", prom: ["wallet_points_credited_total"] },
  { name: "booking.reservations", prom: ["booking_reservations_total"] },
  { name: "limit.lock.events", prom: ["limit_lock_events_total"] },
  { name: "sse.clients", prom: ["sse_clients"] },
  { name: "kafka.messages.consumed", prom: ["kafka_messages_consumed_total"] },
  { name: "kafka.event.age", prom: ["kafka_event_age_seconds"] },
];

const OPTIONAL_METRICS = [
  { name: "cache.hit", prom: ["cache_hit_total"] },
  { name: "cache.miss", prom: ["cache_miss_total"], hint: "cache lane has not emitted this yet" },
];

const REQUIRED_DASHBOARDS = ["heimdall-red", "heimdall-business"];
const REQUIRED_RULES = ["heimdall-http-p95", "heimdall-sse-clients"];

async function promQuery(expr) {
  const url = `${GRAFANA}/api/datasources/proxy/uid/heimdall-prometheus/api/v1/query?${new URLSearchParams({ query: expr })}`;
  const { body } = await httpJson(url);
  return body?.data?.result ?? [];
}

async function tempoSearch(query, limit = 10) {
  const now = Math.floor(Date.now() / 1000);
  const params = new URLSearchParams({
    q: query,
    limit: String(limit),
    start: String(now - SINCE_MINUTES * 60),
    end: String(now),
  });
  const { body } = await httpJson(
    `${GRAFANA}/api/datasources/proxy/uid/heimdall-tempo/api/search?${params}`,
    6000,
  );
  return body?.traces ?? [];
}

async function countSpans(traceId) {
  const { body } = await httpJson(
    `${GRAFANA}/api/datasources/proxy/uid/heimdall-tempo/api/traces/${traceId}`,
    6000,
  );
  let spans = 0;
  for (const resource of body?.resourceSpans ?? body?.batches ?? []) {
    const scopes = resource.scopeSpans ?? resource.instrumentationLibrarySpans ?? [];
    for (const scope of scopes) spans += scope.spans?.length ?? 0;
  }
  return spans;
}

async function main() {
  if (!JSON_OUT) console.log(`\nHeimdall observability check → ${GRAFANA}\n`);

  // 1. Reachability ---------------------------------------------------------
  const health = await httpJson(`${GRAFANA}/api/health`).catch((error) => ({ ok: false, error }));
  if (health.ok) pass("Grafana reachable", `version ${health.body?.version ?? "?"}`);
  else fail("Grafana reachable", `GET /api/health failed (${GRAFANA})`);

  const [otlpHttp, otlpGrpc] = await Promise.all([
    tcpProbe(TARGET_HOST, OTLP_HTTP_PORT),
    tcpProbe(TARGET_HOST, OTLP_GRPC_PORT),
  ]);
  otlpHttp
    ? pass("OTLP/HTTP collector port", `tcp ${TARGET_HOST}:${OTLP_HTTP_PORT}`)
    : fail("OTLP/HTTP collector port", `tcp ${TARGET_HOST}:${OTLP_HTTP_PORT} closed — run pnpm observe:up`);
  otlpGrpc
    ? pass("OTLP/gRPC collector port", `tcp ${TARGET_HOST}:${OTLP_GRPC_PORT}`)
    : fail("OTLP/gRPC collector port", `tcp ${TARGET_HOST}:${OTLP_GRPC_PORT} closed`);

  const promReady = await httpJson(
    `${GRAFANA}/api/datasources/proxy/uid/heimdall-prometheus/-/ready`,
  ).catch((error) => ({ ok: false, error }));
  promReady.ok
    ? pass("Prometheus ready")
    : fail("Prometheus ready", "datasource proxy /-/ready failed");

  const tempoReady = await httpJson(
    `${GRAFANA}/api/datasources/proxy/uid/heimdall-tempo/ready`,
  ).catch((error) => ({ ok: false, error }));
  tempoReady.ok ? pass("Tempo ready") : fail("Tempo ready", "datasource proxy /ready failed");

  if (!health.ok) return summary();

  // 2. Provisioning ---------------------------------------------------------
  const datasources = await httpJson(`${GRAFANA}/api/datasources`).catch(() => ({ body: [] }));
  const dsUids = new Set((datasources.body ?? []).map((d) => d.uid));
  for (const uid of ["heimdall-prometheus", "heimdall-tempo"]) {
    dsUids.has(uid)
      ? pass(`datasource ${uid}`)
      : fail(`datasource ${uid}`, "infra/grafana/provisioning/datasources/heimdall.yaml not loaded");
  }

  const search = await httpJson(`${GRAFANA}/api/search?query=Heimdall`).catch(() => ({ body: [] }));
  const dashboards = new Map((search.body ?? []).map((d) => [d.uid, d.title]));
  for (const uid of REQUIRED_DASHBOARDS) {
    dashboards.has(uid)
      ? pass(`dashboard ${uid}`, dashboards.get(uid))
      : fail(`dashboard ${uid}`, "not provisioned from infra/grafana/dashboards");
  }

  const rules = await httpJson(`${GRAFANA}/api/v1/provisioning/alert-rules`).catch(() => ({ body: [] }));
  const ruleUids = new Set((rules.body ?? []).map((rule) => rule.uid));
  for (const uid of REQUIRED_RULES) {
    const rule = (rules.body ?? []).find((r) => r.uid === uid);
    ruleUids.has(uid)
      ? pass(`alert rule ${uid}`, `for ${rule.for ?? "?"}, condition ${rule.condition ?? "?"}`)
      : fail(`alert rule ${uid}`, "not provisioned from infra/grafana/provisioning/alerting");
  }

  const states = await httpJson(`${GRAFANA}/api/prometheus/grafana/api/v1/rules`).catch(() => ({
    body: null,
  }));
  const stateByUid = new Map();
  for (const group of states.body?.data?.groups ?? []) {
    for (const rule of group.rules ?? []) stateByUid.set(rule.uid ?? rule.name, rule.state);
  }
  if (stateByUid.size > 0) {
    for (const uid of REQUIRED_RULES) {
      const state = stateByUid.get(uid);
      if (state) pass(`alert state ${uid}`, state);
      else warn(`alert state ${uid}`, "no evaluation state yet (waits for first interval)");
    }
  }

  // 3. Metrics --------------------------------------------------------------
  const namesResponse = await httpJson(
    `${GRAFANA}/api/datasources/proxy/uid/heimdall-prometheus/api/v1/label/__name__/values`,
  ).catch(() => ({ body: null }));
  const names = new Set(namesResponse.body?.data ?? []);
  if (names.size === 0) {
    fail("Prometheus metric names", "no names returned — metrics have not been exported yet");
  } else {
    for (const metric of REQUIRED_METRICS) {
      const found = metric.prom.find((candidate) => names.has(candidate));
      found
        ? pass(`metric ${metric.name}`, found)
        : fail(`metric ${metric.name}`, `missing (${metric.prom.join(" | ")})`);
    }
    for (const metric of OPTIONAL_METRICS) {
      const found = metric.prom.find((candidate) => names.has(candidate));
      found
        ? pass(`metric ${metric.name}`, found)
        : warn(`metric ${metric.name}`, metric.hint ?? "optional metric absent");
    }
  }

  const business = [
    ["wallet.points.credited", "sum(wallet_points_credited_total)"],
    ["booking.reservations", "sum(booking_reservations_total)"],
    ["limit.lock.events", "sum(limit_lock_events_total)"],
    ["kafka.messages.consumed", "sum(kafka_messages_consumed_total)"],
    ["sse.clients", "sum(sse_clients)"],
  ];
  for (const [label, expr] of business) {
    const result = await promQuery(expr).catch(() => []);
    const value = result[0]?.value?.[1];
    if (value !== undefined) pass(`value ${label}`, value);
    else warn(`value ${label}`, "no samples in the last ~5m (counter series is stale until the next event)");
  }

  // 4. Traces ---------------------------------------------------------------
  const httpTraces = await tempoSearch('{resource.service.name=~"bff-web|bff-mobile"}').catch(() => []);
  if (httpTraces.length > 0) {
    const totalSpans = httpTraces.reduce((sum, trace) => sum + (trace.spanSets?.[0]?.spans?.length ?? 0), 0);
    pass(
      "HTTP spans in Tempo",
      `${httpTraces.length} trace(s) in ${SINCE_MINUTES}m, ${totalSpans} matched span(s)`,
    );
    const sample = httpTraces.slice(0, 3);
    let sampled = 0;
    for (const trace of sample) sampled += await countSpans(trace.traceID).catch(() => 0);
    if (sampled > 0) pass("Tempo trace detail", `${sampled} span(s) in ${sample.length} trace(s)`);
    else warn("Tempo trace detail", "search returns traces but /api/traces is empty");
    const namesSeen = new Set(httpTraces.map((trace) => trace.rootTraceName));
    pass("HTTP span names", [...namesSeen].slice(0, 5).join(", "));
  } else {
    fail(
      "HTTP spans in Tempo",
      `no bff-web/bff-mobile traces in the last ${SINCE_MINUTES}m — is OTEL_EXPORTER_OTLP_ENDPOINT set for the BFFs?`,
    );
  }

  const consumerTraces = await tempoSearch('{name=~"kafka.consume.*"}').catch(() => []);
  if (consumerTraces.length > 0) {
    pass("consumer spans in Tempo", `${consumerTraces.length} kafka.consume trace(s)`);
    let linkedTrace = null;
    for (const trace of consumerTraces.slice(0, 12)) {
      const links = await httpJson(
        `${GRAFANA}/api/datasources/proxy/uid/heimdall-tempo/api/traces/${trace.traceID}`,
      ).catch(() => ({ body: null }));
      if (JSON.stringify(links.body ?? {}).includes("links")) {
        linkedTrace = trace;
        break;
      }
    }
    if (linkedTrace) pass("producer link present", `outbox traceparent linked in ${linkedTrace.traceID.slice(0, 12)}…`);
    else warn("producer link present", "none of the last 12 consumer traces has a producer link");
  } else {
    fail(
      "consumer spans in Tempo",
      "no kafka.consume spans — start the workers and make one booking to move an event",
    );
  }

  const sseTraces = await tempoSearch('{name="sse.connection"}').catch(() => []);
  if (sseTraces.length > 0) pass("SSE connection spans", `${sseTraces.length} connection trace(s)`);
  else warn("SSE connection spans", "no *closed* /events connection in the window (open SSE spans export on close)");

  return summary();
}

function summary() {
  const failed = results.filter((result) => result.status === "FAIL");
  const warned = results.filter((result) => result.status === "WARN");
  const passed = results.filter((result) => result.status === "PASS");

  if (JSON_OUT) {
    console.log(JSON.stringify({ passed: passed.length, warned: warned.length, failed: failed.length, results }, null, 2));
  } else {
    console.log(
      `\n  ${passed.length} passed, ${warned.length} warned, ${failed.length} failed\n`,
    );
    if (failed.length > 0) {
      console.log("  Failures:");
      for (const failure of failed) console.log(`   - ${failure.label}: ${failure.detail}`);
      console.log("");
    }
  }
  process.exit(failed.length > 0 ? 1 : 0);
}

await main();
