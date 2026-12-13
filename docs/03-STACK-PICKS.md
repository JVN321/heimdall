# 03 — Stack Picks: exact versions, wiring, and the gotchas that cost hours

> **Historical design pack (pre-build).** Some picks here (Expo/Re.Pack, SigNoz, k3d) were
> superseded during implementation. The shipped stack is in [`ARCHITECTURE.md`](../ARCHITECTURE.md) §3/§4.

Everything here is "new but proven": shipped, stable, and used in production —
but not the thing you used in 2022. Versions are the ones current at the time of
writing; pin them, then verify with `pnpm outdated` at install time.

---

## Version ledger

| Layer | Pick | Version (current) | Why this, not the older thing |
|---|---|---|---|
| Runtime | Node.js | 26.x LTS-line | Native TS stripping, `--watch`, stable `fetch`; 22 is maintenance-only now |
| Package manager | pnpm | 12.x | Content-addressed store, strict node_modules (catches phantom deps) |
| Monorepo | Turborepo | 2.x | Task graph + cache in ~30 min; no daemon |
| Boundary lint | dependency-cruiser | 16.x | Enforces "remotes never import each other" — a real artifact for #2 |
| Language | TypeScript | 5.9+ / 6.x | `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` |
| Web bundler | Rspack | 2.x | Rust webpack; first-class MF2 support, no Vite-plugin risk |
| Federation | `@module-federation/enhanced` | 2.x | The MF2 reference implementation |
| Web UI | React | 19.2 | Required by Expo SDK 57; Actions, `use()`, compiler-friendly |
| Native | Expo SDK | 57 | RN 0.86, React 19.2.3, Hermes v1. **Expo UI** (SwiftUI + Jetpack Compose) stable since SDK 56 |
| Native routing | Expo Router | v7 | File-based, typed routes, same mental model as web |
| Native MFE | Re.Pack | 5.x | Rspack + MF2 for RN mini-apps; the only credible option |
| Web data | TanStack Query | 5.x | Client cache tier for #4; `staleTime`, optimistic, devtools |
| Styling | NativeWind | 4.x stable / 5 RC | One Tailwind source → web + native. v4 = Tailwind 3; v5 = Tailwind 4 but still RC (Uniwind is the faster alternative) |
| BFF runtime | Hono | 4.x | Web-standard, tiny, same code on Node/Bun/Workers |
| GraphQL server | GraphQL Yoga | 5.x | Hono adapter, persisted queries, low overhead |
| GraphQL schema | Pothos | 4.x | Code-first, plugin ecosystem, typed resolvers |
| REST contract | OpenAPI | 3.1 | JSON Schema 2020-12 alignment; Scalar for the docs page |
| Validation | Zod | 4.x | One schema → runtime validation + TS types + OpenAPI |
| SQL | PostgreSQL | 18.x | Logical-replication improvements, generated-column replication |
| SQL client | Drizzle ORM | 0.4x | Typed SQL, real migrations, no lazy-loading surprises |
| NoSQL | MongoDB | 8.x | Change streams, flexible documents, mature Node driver |
| Cache | Valkey | 9.x | BSD Redis fork; lower memory at small values, no licence Q&A |
| Broker | Redpanda | 25.x | Kafka 4.x protocol, no JVM, schema registry + HTTP proxy included |
| CDC | Debezium | 3.x | Postgres `pgoutput` connector, the reference implementation |
| Kafka client | KafkaJS | 2.x | Pure JS, OTel instrumentation available |
| Contracts | AsyncAPI | 3.x | Event contract artifact for #6 |
| Auth | Better Auth | 1.x | TS-native sessions, passkeys, 2FA, org plugin |
| Observability | OpenTelemetry JS | 2.x | Vendor-neutral, auto-instrumentation for pg/mongo/kafkajs |
| OTel backend | SigNoz | current | OTel-native, single pane, ClickHouse, fast local install |
| RUM | Sentry | 10.x | Web + RN errors/session replay |
| LLM tracing | Langfuse | 3.x | Self-host, OTel GenAI conventions |
| Feature flags | Unleash | 7.x | Self-host, used in the legacy cutover story |
| CI/CD | GitHub Actions | — | Free for public repos, visible YAML for #7 |
| SAST | Semgrep + CodeQL | current | Fast PR feedback + deep dataflow |
| Container/IaC | Trivy | 0.6x | Image + fs + config + SBOM in one tool |
| Secrets | Gitleaks | 8.x | Diff + history |
| Actions audit | zizmor | 1.x | Catches workflow injection; cheap differentiator |
| DAST | OWASP ZAP | 2.16 | Baseline scan of the preview URL |
| Load test | k6 | 1.x | Scriptable, good output for slides |
| K8s autoscaling | KEDA + HPA + Karpenter | current | Queue-lag scaling for the #9 evidence |
| Local k8s | k3d | 5.x | 2-minute cluster, real HPA events |
| Mobile CI | EAS Build + Update | — | No signing-certificate afternoon |

---

## Postgres 18 — the three settings that make CDC work

```conf
wal_level = logical
max_replication_slots = 10
max_wal_senders = 10
```

Then, per database:

```sql
CREATE PUBLICATION dbz_publication FOR TABLE orders, customers, outbox;
-- Debezium needs the full "before" image for updates:
ALTER TABLE orders REPLICA IDENTITY FULL;
```

Two traps:

- **`REPLICA IDENTITY FULL`** — without it, UPDATE events carry only the primary
  key and your read-model projector silently produces half-documents.
- **Publication created before the table exists** — `FOR ALL TABLES` avoids it,
  but then every new table streams, including migration metadata. Use explicit
  tables and re-run the grant when you add one.

Mongo must run as a **replica set** even single-node, or change streams throw:
`mongod --replSet rs0` then `rs.initiate()`. Docker Compose needs a healthcheck
that waits for the initiate, otherwise the projector crash-loops on boot.

---

## Debezium — connector config that actually starts

```json
{
  "name": "pg-outbox",
  "config": {
    "connector.class": "io.debezium.connector.postgresql.PostgresConnector",
    "plugin.name": "pgoutput",
    "database.hostname": "postgres",
    "database.port": "5432",
    "database.user": "debezium",
    "database.password": "${file:/secrets/dbz.properties:password}",
    "database.dbname": "app",
    "topic.prefix": "app",
    "table.include.list": "public.outbox,public.orders",
    "publication.autocreate.mode": "disabled",
    "tombstones.on.delete": "false",
    "key.converter": "io.confluent.connect.avro.AvroConverter",
    "key.converter.schema.registry.url": "http://redpanda:8081",
    "value.converter": "io.confluent.connect.avro.AvroConverter",
    "value.converter.schema.registry.url": "http://redpanda:8081",
    "transforms": "outbox",
    "transforms.outbox.type": "io.debezium.transforms.outbox.EventRouter",
    "transforms.outbox.table.field.event.key": "aggregate_id",
    "transforms.outbox.table.field.event.type": "event_type",
    "transforms.outbox.table.field.event.payload": "payload",
    "transforms.outbox.route.by.field": "aggregate_type",
    "transforms.outbox.route.topic.replacement": "domain.${routedByValue}.v1"
  }
}
```

Why the EventRouter: your `outbox` table becomes the public event contract, and
you get `domain.order.v1`, `domain.customer.v1` topics without hand-writing a
producer. The outbox table shape is fixed:

```sql
CREATE TABLE outbox (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  aggregate_type text NOT NULL,
  aggregate_id   text NOT NULL,
  event_type     text NOT NULL,
  payload        jsonb NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now()
);
```

Pin converter versions to match the Connect image; a mismatch is the #1 cause of
"connector starts but produces nothing".

---

## MF2 on Rspack — the host in 20 lines

```ts
// apps/web-shell/rspack.config.ts
import { ModuleFederationPlugin } from '@module-federation/enhanced/rspack';

export default {
  plugins: [
    new ModuleFederationPlugin({
      name: 'shell',
      remotes: {
        dashboard: 'dashboard@http://localhost:3001/remoteEntry.js',
        operations: 'operations@http://localhost:3002/remoteEntry.js',
      },
      shared: {
        react: { singleton: true, requiredVersion: '19.2.0' },
        'react-dom': { singleton: true, requiredVersion: '19.2.0' },
        '@tanstack/react-query': { singleton: true },
        zod: { singleton: true },
      },
    }),
  ],
};
```

Rules that prevent a 02:00 debugging session:

- **Let the manifest drive remotes in prod.** Hard-coded localhost URLs are fine
  in dev; prod reads a `/remotes.json` at boot so a remote can be redeployed
  without rebuilding the shell.
- **Nothing but singletons in `shared`.** Sharing a leaf utility causes duplicate
  copies and mysterious state bugs.
- **Wrap every remote in an error boundary with a skeleton**, and make the
  boundary *visible* in the demo. Version-drift resilience is part of the point.
- **Never import across remotes.** `dependency-cruiser` rule:
  `mfe-*` may not depend on another `mfe-*`.

For mobile, Re.Pack 5 exposes the same `./App` contract; the Expo app registers
mini-apps from a manifest. Keep the contract to `{ mount(el, props), unmount() }`
— that's all MF2 needs and all you should promise.

---

## Hono + GraphQL Yoga + Pothos

```ts
// apps/bff-web/src/index.ts
import { Hono } from 'hono';
import { yoga } from './graphql';

const app = new Hono();
app.on(['GET', 'POST'], '/graphql', (c) => yoga.fetch(c.req.raw));
app.get('/healthz', (c) => c.json({ ok: true }));
export default app;
```

```ts
// apps/bff-web/src/graphql.ts
import { createYoga } from 'graphql-yoga';
import { usePersistedOperations } from '@graphql-yoga/plugin-persisted-operations';

export const yoga = createYoga({
  schema,
  plugins: [
    usePersistedOperations({
      getPersistedOperation: (hash) => store.get(hash),
      // dev only: allow arbitrary documents
      allowArbitraryOperations: process.env.NODE_ENV !== 'production',
    }),
  ],
  maskedErrors: process.env.NODE_ENV === 'production',
  graphiql: process.env.NODE_ENV !== 'production',
});
```

DataLoader lives beside the resolvers, keyed per request (not module-global — a
module-global loader leaks data across tenants and is the classic review finding).

---

## Valkey — cache-aside with single-flight and tags

```ts
async function readThrough<T>(key: string, tags: string[], ttl: number, load: () => Promise<T>) {
  const hit = await redis.get(key);
  if (hit) return JSON.parse(hit) as T;

  const lock = await redis.set(`lock:${key}`, '1', { NX: true, PX: 2000 });
  if (!lock) {
    await sleep(50);
    const retry = await redis.get(key);
    if (retry) return JSON.parse(retry) as T;
  }
  try {
    const value = await load();
    const jitter = Math.floor(ttl * (0.9 + Math.random() * 0.2));
    await redis
      .multi()
      .set(key, JSON.stringify(value), { EX: jitter })
      .sAdd(`tag:${tags[0]}`, key)
      .exec();
    return value;
  } finally {
    if (lock) await redis.del(`lock:${key}`);
  }
}
```

Invalidation on CDC:

```ts
// cache-invalidator consumer
for (const evt of batch) {
  const tags = deriveTags(evt);              // ['order:123', 'feed:7']
  for (const tag of tags) {
    const keys = await redis.sMembers(`tag:${tag}`);
    if (keys.length) await redis.del(...keys, `tag:${tag}`);
  }
}
```

Expose the counters with `INFO stats` + your own `hits/misses` counters, and put
them on the dashboard. A cache without a hit-ratio graph is a rumour.

---

## OTel — one trace across the async hop

```ts
// packages/observability/src/index.ts
import { NodeSDK } from '@opentelemetry/sdk-node';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';

new NodeSDK({
  serviceName: process.env.OTEL_SERVICE_NAME,
  traceExporter: new OTLPTraceExporter({ url: 'http://otel-collector:4318/v1/traces' }),
  instrumentations: [
    getNodeAutoInstrumentations({
      '@opentelemetry/instrumentation-fs': { enabled: false },
    }),
  ],
}).start();
```

Start it with `node --require ./instrumentation.js dist/index.js` (or
`--import`), **before** anything else loads. Loading it late produces spans with
no parent and a demo that looks broken.

Propagate through Kafka headers:

```ts
import { propagation, context } from '@opentelemetry/api';

const headers: Record<string, string> = {};
propagation.inject(context.active(), headers);
await producer.send({ topic, messages: [{ key, value, headers }] });
```

and `propagation.extract` on the consumer side. Without this, the async half of
the trace is a separate trace and the "one waterfall" claim collapses.

---

## SigNoz local install

Use their official Compose bundle (ClickHouse + collector + UI). Budget 10
minutes and ~2 GB RAM. Then:

- Set `OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318` for local dev.
- Create three saved views before the demo: **slow traces**, **errors**, **CDC lag**.
- Create the five alert rules from `01-DECISION-MATRIX.md` §8 and point them at a
  webhook you can show (Slack incoming webhook or a Telegram bot).
- Keep one pre-recorded clip of the alert firing. Live demos fail; a clip is
  insurance that still earns the point.

---

## Better Auth — the two-client setup

- `bff-web`: cookie session, `SameSite=Lax`, `HttpOnly`, CSRF token, 15-min
  sliding expiry.
- `bff-mobile`: bearer JWT from the same identity store, short access token +
  refresh token in `expo-secure-store`.
- One `auth` instance, two transports. Do not run two auth systems.
- Passkeys + TOTP are 2 config flags and make the security slide look serious.

---

## Docker Compose profiles

```yaml
profiles: [core]        # postgres, mongo, valkey, redpanda
profiles: [stream]      # debezium, projector, sse-fanout
profiles: [observe]     # otel-collector, signoz, clickhouse
profiles: [legacy]      # soap-sim, kong
profiles: [all]
```

`make up` = `core,stream`; `make demo` = `all`. Being able to boot a *small*
stack is what saves you when the laptop is at 90% memory during the recording.

Memory budget on a 16 GB machine:

| Profile | RAM |
|---|---|
| core | ~1.2 GB |
| stream | ~1.0 GB |
| observe (SigNoz + ClickHouse) | ~2.2 GB |
| legacy | ~0.6 GB |
| dev servers + 2 emulators | ~3.5 GB |

If you are under 16 GB, run SigNoz in the cloud free tier and keep only the
collector local. Do not discover this on demo day.

---

## What to verify on install day

1. `wal_level=logical` actually applied (`SHOW wal_level`).
2. Debezium connector `RUNNING`, and one event visible in Redpanda Console.
3. One trace with ≥ 6 spans across HTTP → pg → kafka.
4. A remote loads from a *different origin* in the shell.
5. Signed APK / TestFlight build installs on a real phone (not just simulator).
6. `make up` from clean volumes succeeds twice in a row.

If all six pass before Day 1, you have already banked most of the points.
