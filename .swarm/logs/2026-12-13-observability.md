# Lane O1 — observability (rubric #8)

Date: 2026-12-13 (IST) · Lane: O1 · Plan: `docs/19-PLATFORM-SCORE-PLAN.md` §3
Manager: main session · Worker: this session · Commits: **none** (lane rule)

## Ownership touched

| Path | Change |
| --- | --- |
| `packages/observability/package.json` | + `@opentelemetry/exporter-metrics-otlp-http`, `+@opentelemetry/resources`, `+@opentelemetry/sdk-metrics`; subpath export `./telemetry` |
| `packages/observability/src/telemetry.ts` | SDK init (traces + metrics, resource, service/env, graceful shutdown, no signal handlers) |
| `packages/observability/src/metrics.ts` | 10 instruments + in-process snapshot + p50/p95/p99 |
| `packages/observability/src/spans.ts` | `withSpan`, `startManualSpan`, W3C `injectTraceparent`, strict `parseTraceparent`, `linkFromTraceparent` |
| `packages/observability/src/http.ts` | `instrumentFetch` (RED metrics, `/metrics`, span rename, `x-trace-id`, env-gated drill hook) |
| `packages/observability/src/events.ts` | domain event → business metric mapping |
| `packages/observability/src/env.ts` | `serviceNameFromEnv` (kept out of the SDK entrypoint) |
| `packages/observability/src/*.test.ts` | 20 tests (5 files) |
| `apps/bff-web/src/index.ts` | init before app load, instrumented fetch, graceful shutdown |
| `apps/bff-mobile/src/index.ts` | same (keeps its sql.end shutdown) |
| `apps/workers/src/telemetry.ts` | new — worker SDK init, service `workers` |
| `apps/workers/src/kafka.ts` | consumer span per message with producer link; consumed/age metrics; exported `readTraceparent` / `eventAgeSeconds` |
| `apps/workers/src/consumers/metrics.ts` | new — metrics-only consumer group (no side effects) |
| `apps/workers/src/consumers/sse-fanout.ts` | `sse.connection` span, `sse.clients` gauge, `/metrics` surface |
| `apps/workers/src/main.ts` | init + metrics consumer + telemetry shutdown |
| `apps/workers/src/kafka.test.ts` | new — 4 tests (traceparent header/payload, age, EventRouter shape) |
| `infra/grafana/provisioning/datasources/heimdall.yaml` | new — uids `heimdall-prometheus`, `heimdall-tempo` |
| `infra/grafana/provisioning/dashboards/heimdall.yaml` | new — file provider, folder Heimdall |
| `infra/grafana/provisioning/alerting/heimdall.yaml` | new — contact point, 2 rules, policy |
| `infra/grafana/dashboards/heimdall-red.json` | new — 9 panels |
| `infra/grafana/dashboards/heimdall-business.json` | new — 10 panels |
| `docker-compose.yml` | observe profile: 4 bind mounts (`:ro,z`) only; ports/profile unchanged |
| `scripts/observe-check.mjs` | new — read-only proof (PASS/FAIL/WARN) |
| `scripts/observe-drill.mjs` | new — deterministic p95 / SSE drills |
| `docs/OBSERVABILITY.md` | new — runbook, file map, alert drills, honest limits, core patch |
| `packages/observability/.turbo/*` | pre-existing build logs, untouched |

Not touched: `apps/bff-web/src/graphql/**`, `apps/bff-mobile/src/api/**`, UI packages,
`packages/core/**`, `drizzle/**`, `.github/**`.

## What was verified live (otel-lgtm on :3005, 2026-12-13 ~02:07–02:35 IST)

- Grafana 13.3.2; datasources `heimdall-prometheus`, `heimdall-tempo` provisioned.
- Dashboards `heimdall-red`, `heimdall-business` provisioned.
- Alert rules `heimdall-http-p95` (for 2m), `heimdall-sse-clients` (for 2m) provisioned.
- Metric names observed in Prometheus (not guessed):
  `http_server_requests_total`, `http_server_duration_milliseconds_bucket`,
  `wallet_points_credited_total`, `booking_reservations_total`, `limit_lock_events_total`,
  `sse_clients`, `kafka_messages_consumed_total`, `kafka_event_age_seconds`.
  (`http_server_request_duration_seconds_*` also arrives from OTel's HTTP instrumentation.)
- Prometheus labels confirm `deployment_environment="demo"`, `service_name` ∈ {bff-web, bff-mobile, workers}.
- Tempo spans: `GET /healthz`, `POST /graphql` (bff-web), `kafka.consume domain.<aggregate>.v1` (workers),
  `sse.connection` (workers). HTTP span names are the route-renamed auto spans.
- Business values after `pnpm smoke:pass` + a limits lock drill: points credited 825 (DINING)
  then 1725, reservations created/checked_in/cancelled, limit events updated+locked.
- Alert `heimdall-http-p95` reached **firing** after `node scripts/observe-drill.mjs --p95`
  (240 × 900 ms; the alert query returned 968 ms, `for: 2m`, state `pending` → `firing`,
  then `Normal` once the 5-minute window drained). Captured from
  `/api/prometheus/grafana/api/v1/rules`.
- Alert `heimdall-sse-clients` reached **firing** (`value 1e+00`, activeAt set) with no UI
  tab open, then resolved to **Normal** within one evaluation after
  `node scripts/observe-drill.mjs --sse` connected a client. The expression was reworked
  (`or vector(0)`) so a stale event-age series cannot flap the rule to NoData.
- Zero-cost mode verified: `BFF_WEB_PORT=4101` with **no** `OTEL_EXPORTER_OTLP_ENDPOINT`
  booted, served `/healthz` 200, `/metrics` reported `telemetryEnabled: false`, and no
  `x-trace-id` header/span was produced.
- Workers OTLP stayed fresh for 10+ minutes after the final restart (`target_info` sample
  age < 5 s), so the earlier one-off stall is not a standing defect (see open items).
- `node scripts/observe-check.mjs`: 31 PASS / 3 WARN / 0 FAIL with the stack up
  (WARN: cache hit/miss not emitted by the cache lane yet; producer link absent because
  core does not inject `traceparent`). Fails honestly when Grafana is unreachable:
  `GRAFANA_URL=http://localhost:3999 node scripts/observe-check.mjs` → 3 FAIL, exit 1.

## Decisions worth knowing

1. **No core edits.** `packages/core` is owned by other lanes and concurrently modified.
   Manual spans for `outbox.write`, `wallet.credit`, `booking.create`, `limit.recordSpend`
   and the outbox `traceparent` injection are specified as an exact patch in
   `docs/OBSERVABILITY.md` §9 and reported to the manager. The observability helpers are
   tested and would make that patch two lines per site.
2. **Business metrics from the event stream, not the BFF.** A fifth, read-only consumer
   group `metrics` counts `wallet.credited`, `reservation.*`, `limit.*`. This measures web,
   mobile and legacy cage traffic identically and avoids double counting across the four
   domain consumers. `apps/workers/src/index.ts` (the documented four-worker map) is
   unchanged on purpose; the metrics tap is an observability component, not a domain worker.
3. **Metrics instruments are attached after `sdk.start()`.** The OTel metrics API has no
   proxy meter (unlike tracers), so instruments created before the provider are silently
   no-ops. This was caught live: the first export had HTTP spans but no app counters.
4. **SSE gauge unit is `{client}`, not `1`.** The OTLP→Prometheus translation appends
   `_ratio` to unit-`1` gauges (`sse_clients_ratio`); `{client}` keeps `sse_clients`, which
   the dashboards and the alert query use.
5. **Span names are rewritten in the wrapper, not duplicated.** HttpInstrumentation creates
   the server span; `instrumentFetch` renames it to `METHOD /route` and sets `http.route`.
   Plan §7's "auto-instrumentation can duplicate spans" is avoided: one span per request.
6. **Drill hook is env-gated** (`OBSERVE_FAULT_ENABLED=true`) and measured end-to-end, so a
   drill cannot move a PromQL percentile with data the platform never emitted.
7. **p95 drill sends 240 requests.** A 5-minute p95 cannot move with a handful of slow
   requests while the UI polls GraphQL; the first 40-request drill correctly did not fire.
8. **SELinux.** Bind mounts use `:ro,z`; without it Grafana cannot read `infra/grafana/**`
   on Fedora (observed: `Permission denied`).

## Commands run (all exited 0)

```bash
pnpm install --offline --prefer-offline
pnpm --filter @resort/observability typecheck
pnpm --filter @resort/observability lint
pnpm --filter @resort/observability test          # 5 files, 20 tests
pnpm --filter @resort/bff-web typecheck
pnpm --filter @resort/bff-mobile typecheck
pnpm --filter @resort/workers typecheck
pnpm --filter @resort/workers lint
pnpm --filter @resort/workers test                # 2 files, 8 tests
pnpm typecheck:scripts                            # unchanged, still green
node --check scripts/observe-check.mjs
node --check scripts/observe-drill.mjs
docker compose --profile observe up -d otel-lgtm
NO_RESET=1 OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318 OBSERVE_FAULT_ENABLED=true bash scripts/stack.sh up
node scripts/smoke-pass.mjs                       # 16/16, drives the booking trace
node scripts/observe-drill.mjs --p95              # alert fires
node scripts/observe-check.mjs                    # 31 PASS / 3 WARN / 0 FAIL
```

## Open items / handoff

1. Manager applies the `packages/core` hooks (docs §9) — then `observe-check` turns the
   producer-link WARN into PASS and Tempo shows `wallet.credit`/`booking.create`/
   `limit.recordSpend`/`outbox.write`.
2. Cache lane calls `recordCache("hit"|"miss")` from `packages/observability` (one line in
   its `withCache`); the metric, dashboard panel and checker entry already exist.
3. `ARCHITECTURE.md` §3/§8 and `RUNBOOK.md` need the three new OTel deps, the service names,
   the observe profile mounts and the `pnpm observe:*` scripts (manager owns root docs).
4. `PROGRESS.md` rubric #8 row: update with the evidence above; do not claim core spans.
5. Known environment note: the app processes must be restarted after
   `OTEL_EXPORTER_OTLP_ENDPOINT` is exported; they read it once at boot.
6. Observed **once** during the run: an earlier workers process stopped exporting OTLP
   after its first minute while the process (Kafka consumers + SSE server) stayed alive.
   Restarting workers restored export; the next process stayed fresh for 10+ minutes.
   Not reproduced on demand, cause unknown, recorded rather than hidden. If it recurs, run
   the workers with `OTEL_LOG_LEVEL=warn` and capture the exporter diagnostics;
   `scripts/observe-check.mjs` fails on the resulting missing metrics, so it cannot hide.

## Follow-up — 2026-12-13 03:10 IST (drill completion + manager restart)

- `node scripts/observe-drill.mjs --sse --seconds 2400` completed: one SSE client held
  for 40 minutes, `sse.clients` observed at 1–2 the whole time, and the
  `heimdall-sse-clients` rule stayed **Normal** while it was attached. Fixed the stale
  console message in the script (said "5m window"; the rule is 2m).
- The manager restarted the stack at 21:45Z **with** the telemetry env preserved:
  `workers` and `bff-web` logs both report `telemetry:true`,
  `otlpEndpoint:http://localhost:4318`, and `/metrics` reports
  `telemetryEnabled:true`. No action needed.
- Live state after that restart: no UI tab is attached (`sse_clients` 0), so
  `heimdall-sse-clients` is **pending** and fires after 2m by design; opening
  `http://localhost:3000` or `observe-drill --sse` resolves it. `kafka.event.age` was
  14405 s on the first replayed event (CDC backfill), which correctly trips the lag arm.
  `heimdall-http-p95` is inactive.
