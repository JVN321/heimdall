# Observability — traces, metrics, dashboards, alerts

> Rubric #8 runbook. Everything here is wired to **grafana/otel-lgtm** (Grafana +
> Tempo + Loki + Prometheus + OTel Collector in one container) on port **3005**.
> Nothing in the default `pnpm docker:up` profile changes: the stack is opt-in.

## 1. What runs where

```
bff-web  :4001 ─┐
bff-mobile :4002 ├─ OTLP/HTTP :4318 ─► otel-lgtm collector ─► Tempo     (traces)
workers  :4010 ─┘                                        ├─► Prometheus (metrics)
                                                          └─► Loki       (collector logs)
                                                     Grafana :3005 ─ dashboards + alerts
```

| Process | Service name | Init point | Telemetry code |
| --- | --- | --- | --- |
| Web BFF | `bff-web` | `apps/bff-web/src/index.ts` | `packages/observability/src/telemetry.ts` |
| Mobile BFF | `bff-mobile` | `apps/bff-mobile/src/index.ts` | same |
| Consumers | `workers` | `apps/workers/src/telemetry.ts` (imported first by `main.ts`) | same + `apps/workers/src/kafka.ts` |

Every resource carries `service.name`, `service.version` and
`deployment.environment=demo` (`DEPLOYMENT_ENVIRONMENT` overrides it). In
Prometheus those become the labels `service_name`, `service_version` and
`deployment_environment` because the image's `prometheus.yaml` promotes them.

**Zero cost when off.** If `OTEL_EXPORTER_OTLP_ENDPOINT` is unset there is no
SDK, no exporter, no timer and no outbound connection; `withSpan` uses the
API's no-op tracer. The `/metrics` snapshot below still works (counters only
live in process memory). The SDK is imported through
`@resort/observability/telemetry`; domain code imports the API-only entrypoint,
so the exporters are never loaded when tracing is off.

## 2. Start it

```bash
pnpm stack:up:observe                             # full stack + otel-lgtm, apps export OTLP
# or, when the collector is already up next to a running stack:
pnpm observe:up && pnpm stack:restart             # restart auto-detects the collector
node scripts/observe-check.mjs                    # 30+ PASS/FAIL checks
```

- `scripts/stack.sh` **auto-detects** the observe profile: if the `otel-lgtm`
  container is already running, `up`/`restart` export
  `OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318` into every app process even
  when the caller forgot `OBSERVE=1`/`--observe`. A bare `pnpm stack:restart`
  after `pnpm observe:up` therefore keeps the dashboards populated.
- To start the collector *and* the apps in one command use
  `pnpm stack:up:observe` (or `OBSERVE=1 pnpm stack:up`). The container profile is
  brought up and health-checked before the apps start.
- `pnpm observe:up` also works while the rest of the stack is already running.
- Telemetry init reads the env once at boot; a process started before the
  collector (or before the variable was set) stays silent by design — restart the
  apps to pick it up.
- `pnpm stack:up` without `NO_RESET=1` reseeds the database; `stack:up` with the
  variable keeps existing data.
- The container is **not** in the default profile, so `pnpm docker:down` (no
  profile) leaves it running. Stop it with
  `docker compose --profile observe down`.
- On SELinux hosts the Grafana bind mounts carry `:z`; without that label
  Grafana cannot read `infra/grafana/**` and dashboards silently do not appear.

## 3. Trace one booking

The web BFF emits an HTTP server span for every request. The wrapper renames it
to `METHOD /route` (`POST /graphql`, `GET /healthz`) and answers with an
`x-trace-id` response header, so a browser devtools session can be joined to
Tempo.

```bash
# 1. a real booking, exactly the path the UI uses
node scripts/smoke-pass.mjs        # books, signs a pass, staff check-in

# 2. find the request in Tempo (Grafana → Explore → Tempo → Search)
#    TraceQL:  { resource.service.name = "bff-web" }
#              { name = "POST /graphql" }
```

Each booking writes an outbox row; Debezium publishes it to
`domain.reservation.v1`; every consumer group creates one span:

```
{ resource.service.name = "workers" && name =~ "kafka.consume.*" }
```

| Span | Where | Attributes |
| --- | --- | --- |
| `POST /graphql`, `GET /healthz`, `POST /api/v1/...` | bff-web, bff-mobile | auto HTTP span, renamed with `http.route`, `http.response.status_code` |
| `sse.connection` | workers (`sse-fanout`) | `http.request.method`, `http.route=/events`; ends on disconnect |
| `kafka.consume domain.<aggregate>.v1` | workers (`runConsumer`) | `messaging.system=kafka`, `messaging.destination.name`, `messaging.consumer.group.name`, `messaging.message.id`, `heimdall.event.type` |
| `POST` (client) | workers, legacy settler | outbound SOAP POST, nested under its consumer span |

Async propagation is modelled with **links**, not fake parents: the consumer
reads `traceparent` from the Kafka header first, then from the outbox payload,
and adds a producer link when present. `packages/core/src/outbox/write.ts` now
injects the active W3C `traceparent`, so the link is normally present; a missing
context simply yields an unlinked consumer span. `scripts/observe-check.mjs`
covers this path (34 PASS / 0 WARN / 0 FAIL).

## 4. Metrics

Defined once in `packages/observability/src/metrics.ts`, exported over OTLP
with a 15 s push interval. The Prometheus names below are what the OTLP receiver
actually produced (verified with `__name__/values`, not guessed).

| OTel metric | Prometheus name | Type / labels | Source |
| --- | --- | --- | --- |
| `http.server.requests` | `http_server_requests_total` | counter, `http_request_method`, `http_route`, `http_response_status_code` | `instrumentFetch` in both BFFs |
| `http.server.duration` | `http_server_duration_milliseconds_*` | histogram (ms), `http_request_method`, `http_route` | same |
| `wallet.points.credited` | `wallet_points_credited_total` | counter (points, not events), `wallet_source` | `wallet.credited` event |
| `booking.reservations` | `booking_reservations_total` | counter, `reservation_status` (`created`/`checked_in`/`cancelled`), `reservation_seats` | reservation events |
| `limit.lock.events` | `limit_lock_events_total` | counter, `limit_event` (`updated`/`locked`) | limit events |
| `sse.clients` | `sse_clients` | gauge, unit `{client}` | `sse-fanout` connect/disconnect + 15 s refresh |
| `kafka.messages.consumed` | `kafka_messages_consumed_total` | counter, `messaging_consumer_group_name`, `messaging_destination_name` | `runConsumer` |
| `kafka.event.age` | `kafka_event_age_seconds` | gauge, `messaging_consumer_group_name` | age of the newest consumed event |
| `cache.hit` / `cache.miss` | `cache_hit_total` / `cache_miss_total` | counter, emitted by `packages/core/src/cache` via `recordCache` | `withCache` |

Business counters are produced by the **`metrics` consumer group**
(`apps/workers/src/consumers/metrics.ts`), which has no side effects. Counting
there means web, mobile and the legacy cage ingress are all measured through the
same event path instead of three ad-hoc counters.

Per-process snapshot (useful when no collector is running, and for the drill):

```bash
curl -s localhost:4001/metrics   # bff-web
curl -s localhost:4002/metrics   # bff-mobile
curl -s localhost:4010/metrics   # workers (next to the SSE server)
```

It returns counters, gauges, label breakdowns and p50/p95/p99/max of the last
1024 HTTP durations. It is **not** scraped by Prometheus; Prometheus only
receives OTLP pushes. Restarting a process resets its snapshot.

## 5. Grafana files

| File | Purpose |
| --- | --- |
| `infra/grafana/provisioning/datasources/heimdall.yaml` | stable uids `heimdall-prometheus`, `heimdall-tempo` |
| `infra/grafana/provisioning/dashboards/heimdall.yaml` | file provider, folder **Heimdall**, path `/otel-lgtm/heimdall-dashboards` |
| `infra/grafana/provisioning/alerting/heimdall.yaml` | contact point `heimdall-demo`, both alert rules, notification policy |
| `infra/grafana/dashboards/heimdall-red.json` | RED: requests/min, p95, 5xx ratio, rate by route, consumer rate, event age |
| `infra/grafana/dashboards/heimdall-business.json` | points credited, reservations, limit locks, cache hit/miss, SSE clients, event age |
| `docker-compose.yml` (`otel-lgtm.volumes`) | file-mounts the three provisioning files and the dashboard directory |

The image already ships `prometheus`/`tempo`/`loki` datasources. The repo-owned
uids are **additional**, so a future image update cannot break the dashboards by
renaming a default uid.

## 6. Alerts and how to fire them deterministically

Both rules live in `infra/grafana/provisioning/alerting/heimdall.yaml` and are
evaluated every 30 s by the Grafana ruler.

### Alert 1 — HTTP p95 above 800 ms

- UID `heimdall-http-p95`, condition `histogram_quantile(0.95, …) > 800` for **2 m**.
- `noDataState: OK`: an idle platform is not a slow platform.

```bash
# one-time: the BFF must have the drill hook enabled (default off)
OBSERVE_FAULT_ENABLED=true pnpm --filter @resort/bff-web start

node scripts/observe-drill.mjs --p95      # 240 requests × 900 ms, concurrency 8
```

Why 240: p95 only moves if **more than 5 %** of the 5-minute window is slow, and
the UI keeps polling GraphQL. The drill proves the hook is armed first (it fails
loudly if the BFF ignores `x-observe-fault-ms`), then sends enough slow requests
to dominate the window. Expect `Pending` within ~30 s and `Firing` after ~2 min.
The 5-minute rate window keeps it firing for a few minutes after the burst.

### Alert 2 — no SSE client / consumer lag

- UID `heimdall-sse-clients`, condition
  `clamp_max((sum(sse_clients) == bool 0) + (max(kafka_event_age_seconds) > bool 60), 1) > 0`
  for **2 m**.
- Requirement for both metrics: the workers process is up. If it is down the
  rule is `NoData` (deliberately not `Firing`: absent telemetry is not proof of
  zero listeners).

```bash
node scripts/observe-drill.mjs --sse --seconds 60   # connect one client
# close every Heimdall tab / stop the drill and wait 2 minutes → Firing
# open http://localhost:3000 (the UI holds /events) → Normal within ~1 min
```

Watch both states:

```bash
curl -s localhost:3005/api/prometheus/grafana/api/v1/rules | jq '.data.groups[].rules[] | {uid, state}'
```

The provisioned contact point `heimdall-demo` is a **placeholder webhook**
(`http://127.0.0.1:4319/heimdall-alerts`, no sink). Grafana records the firing
state and logs the failed delivery; no pager/email is configured, and the docs
do not claim otherwise.

## 7. The checker

```bash
node scripts/observe-check.mjs          # human output, exit 1 on any FAIL
node scripts/observe-check.mjs --json   # machine output
```

It is read-only and starts nothing. Checks:

1. Grafana `/api/health`, Prometheus `/-/ready`, Tempo `/ready` (through the
   Grafana datasource proxy — the container publishes only 3005/4317/4318).
2. OTLP TCP ports 4318 and 4317.
3. Provisioned datasources, both dashboards, both alert rules and their
   current state.
4. Every required Prometheus metric name plus live business values.
5. Tempo traces for `bff-web|bff-mobile`, the HTTP span names, `kafka.consume`
   spans, producer links and `sse.connection` spans.

Optional cache metrics are now emitted; the check treats a missing value as WARN, not FAIL.

## 8. Honest limits

- **Core domain spans:** `wallet.credit`, `booking.create`, `booking.check_in` and
  `booking.cancel` are instrumented; `outbox.write` and `limit.recordSpend` are
  not yet wrapped in explicit spans. The outbox already injects `traceparent`,
  so consumer spans carry a producer link even without those two spans.
- **Duplicate HTTP duration metrics.** OTel's HTTP instrumentation exports
  `http_server_request_duration_seconds_*`; this repo also records
  `http_server_duration_milliseconds_*` with **normalized routes** (the auto
  one cannot know `/api/v1/reservations/:id`). Dashboards use the route-aware
  one. Both are honest; the duplication is documented rather than hidden.
- **Business counters have one writer.** `booking_reservations_total`,
  `wallet_points_credited_total` and `limit_lock_events_total` are emitted solely
  by the `metrics` consumer group in `apps/workers/src/consumers/metrics.ts`
  (`recordDomainEvent`), which reads the domain event stream. `packages/core`
  records spans only and never increments these counters directly, so a credit,
  booking or limit lock is counted exactly once — the same way from web, mobile
  and the legacy cage ingress.
- **Single container.** No HA, no Alertmanager, no retention policy beyond the
  image defaults (Prometheus/Tempo local storage on the `grafanadata` volume).
  Losing the container loses the window. That is acceptable for a demo and
  stated here.
- **No application logs in Loki.** Pino writes structured JSON to stdout; the
  collector only receives OTLP. Trace↔log correlation is not claimed.
- **`/metrics` is per process** and resets on restart. It is a debugging
  surface, not the pipeline.
- **p95 alert dilution.** A handful of slow requests cannot move a 5-minute p95;
  that is why the drill sends 240. On a truly idle stack fewer would do.
- **Anonymous Grafana admin** is the image default (`GF_AUTH_ANONYMOUS_ENABLED`).
  Do not expose port 3005 outside a demo host.
- **Memory** ~600–800 MB for the container; the profile stays opt-in.
- macOS/Windows Docker Desktop works unchanged: apps on the host push to
  `localhost:4318`, which the published port forwards.

## 9. Remaining instrumentation (small, optional)

The important pieces are live: both BFFs export server spans and `x-trace-id`, workers
consume with producer links, the outbox injects `traceparent`, and wallet/booking domain
spans exist. Two low-risk spans remain:

- `outbox.write` — wrap the insert so the async hand-off is visible as a child of the request.
- `limit.recordSpend` — wrap the spend transaction so the lock has its own span.

Neither is required for the current dashboards/alerts; both are additive and covered by the
existing `withSpan` helper. If they land, `observe-check` will see the extra spans without a
checker change.

## 10. Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| `observe-check` says Prometheus has no names | Apps started before `OTEL_EXPORTER_OTLP_ENDPOINT` was exported, or the collector was not up. Restart the apps; wait ≥15 s for one push. |
| Dashboards missing in Grafana | Bind mounts unreadable (SELinux) or the container started before `infra/grafana/**` existed. `docker compose --profile observe up -d --force-recreate otel-lgtm`. |
| Alert rules show `Error` | Check `docker logs resort-otel-lgtm | grep -i alert`; the Prometheus datasource uid must be `heimdall-prometheus`. |
| `sse_clients` is 0 | No browser tab is open. Start one, or run `observe-drill --sse`. |
| p95 never moves | Drill not armed (`OBSERVE_FAULT_ENABLED=true` missing) or too few slow requests for the 5-minute window. |
| Port 3005 busy | Another Grafana. Change the host port in `docker-compose.yml` (observe profile) and `GRAFANA_URL`. |

## 11. Proof commands

```bash
pnpm --filter @resort/observability typecheck
pnpm --filter @resort/observability lint
pnpm --filter @resort/observability test
pnpm --filter @resort/bff-web typecheck
pnpm --filter @resort/bff-mobile typecheck
pnpm --filter @resort/workers typecheck
pnpm --filter @resort/workers lint
pnpm --filter @resort/workers test
node scripts/observe-check.mjs
node scripts/observe-drill.mjs --p95     # then watch the rule flip
```
