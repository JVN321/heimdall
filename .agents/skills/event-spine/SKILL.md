---
name: event-spine
description: "Use this skill before writing or reviewing anything on the Postgres → Debezium → Redpanda event spine: the transactional outbox INSERT, the Debezium publication and connector config, KafkaJS producer and consumer code, idempotent projections, and tag-based cache invalidation. Also load it when CDC is failing and you must choose a fallback rung from the event-spine ladder before the decision deadline, instead of debugging the broker past it."
---

# Event Spine — Postgres outbox → Debezium → Redpanda
A domain write commits an outbox row in the same Postgres transaction; Debezium
reads the WAL via `pgoutput`; Redpanda carries `domain.<aggregate>.v1`;
consumers invalidate tags, project Mongo, push SSE. Cache invalidation, the read
model, realtime UI, audit and agent triggers consume one topic
(`docs/02-ARCHITECTURE.md` §2b, §4).

## 1. The outbox table
Fixed shape; routing data goes in `payload`, never in new columns.

```sql
CREATE TABLE outbox (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  aggregate_type text NOT NULL,      -- routes the topic: order, customer
  aggregate_id   text NOT NULL,      -- Kafka message key
  event_type     text NOT NULL,      -- order.shipped, customer.created
  payload        jsonb NOT NULL,     -- full event body
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX outbox_created_at_idx ON outbox (created_at);
```

`created_at` is the replay/polling cursor and lag measure; prune consumed rows after 7 days.

## 2. One transaction, never dual-write
```sql
BEGIN;
UPDATE orders
   SET status = 'shipped', shipped_at = now(), version = version + 1
 WHERE id = $1 AND tenant_id = $2 AND status = 'packed';
-- if 0 rows updated: ROLLBACK and return 409
INSERT INTO outbox (aggregate_type, aggregate_id, event_type, payload)
VALUES ('order', $1::text, 'order.shipped', jsonb_build_object(
  'order_id', $1, 'tenant_id', $2, 'status', 'shipped',
  'version', (SELECT version FROM orders WHERE id = $1),
  'traceparent', $3));
COMMIT;
```

- **Never dual-write to Postgres and Mongo.** The handler writes Postgres only;
  `mongo-projector` writes Mongo from the topic. A failed Mongo call must not
  fail or roll back the domain transaction.
- **Never publish from the request handler.** No `producer.send()` before
  `COMMIT`: the broker is not in the transaction, so it is the same dual-write.
- One event per transaction by default; batch only inside the same `BEGIN`.

## 3. Debezium setup
Postgres 18 config — all three lines, then restart:

```conf
wal_level = logical
max_replication_slots = 10
max_wal_senders = 10
```

Explicit publication, never `FOR ALL TABLES` (it streams migration metadata and every future table):

```sql
CREATE PUBLICATION dbz_publication FOR TABLE orders, customers, outbox;

-- full before-image on updates, or the projector writes half-documents
ALTER TABLE orders    REPLICA IDENTITY FULL;
ALTER TABLE customers REPLICA IDENTITY FULL;
```

Connector config (`pgoutput` + EventRouter):

```json
{
  "name": "pg-outbox",
  "config": {
    "connector.class": "io.debezium.connector.postgresql.PostgresConnector",
    "plugin.name": "pgoutput",
    "database.hostname": "postgres", "database.port": "5432",
    "database.user": "debezium", "database.dbname": "app",
    "database.password": "${file:/secrets/dbz.properties:password}",
    "topic.prefix": "app", "table.include.list": "public.outbox,public.orders",
    "publication.autocreate.mode": "disabled",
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

With `aggregate_type = 'order'` the replacement yields `domain.order.v1`, the event contract consumers subscribe to. `publication.autocreate.mode: disabled`
makes the `CREATE PUBLICATION` above mandatory: adding a table means
`ALTER PUBLICATION dbz_publication ADD TABLE ...` plus a connector restart.
Converters are pinned to the Connect image; a mismatch is the top cause of a
connector that starts but produces nothing.

## 4. KafkaJS: trace headers
Inject on every KafkaJS producer (replay tool, `sse-fanout`, fallback poller):

```ts
import { context, propagation } from '@opentelemetry/api';

const headers: Record<string, string> = {};
propagation.inject(context.active(), headers);   // traceparent + tracestate
await producer.send({ topic, messages: [{ key, value, headers }] });
```

Extract on the consumer. KafkaJS headers are Buffers, so normalise first;
Debezium records carry `traceparent` in the payload written at request time:

```ts
const headers = Object.fromEntries(
  Object.entries(message.headers ?? {}).map(([k, v]) => [k, v?.toString() ?? '']),
);
const parent = propagation.extract(context.active(), {
  traceparent: headers.traceparent ?? payload.traceparent,
});
await context.with(parent, () => handle(topic, payload));
```

Without this the async half is a separate trace and the "one waterfall" claim collapses (`docs/03-STACK-PICKS.md`, tracing section).

## 5. Idempotency and cache invalidation
Consumers are at-least-once; dedupe on the outbox `id` (the event_id):

```sql
CREATE TABLE processed_events (
  consumer     text NOT NULL,
  event_id     uuid NOT NULL,
  processed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (consumer, event_id)
);
```

```ts
const res = await pg.query(
  `INSERT INTO processed_events (consumer, event_id) VALUES ($1, $2)
   ON CONFLICT DO NOTHING`, ['mongo-projector', event.id]);
if (res.rowCount === 0) return;   // already applied: ack, do not re-project
```

The projection is also an upsert keyed by `(aggregate_id, version)`, so redelivery is harmless even if the dedupe row was lost.

Cache invalidation is by tag: readers register keys, the invalidator deletes a
tag's keys then the set.

```
SADD tag:order:123 feed:7 order:123
SADD tag:feed:7    order:123
SETEX feed:7 60 <payload>
-- event: SMEMBERS tag:order:123 -> DEL keys -> DEL tag:order:123
```

Versioned keys (`feed:7:v42`) stop a stale writer resurrecting a dead key (risk
R13). TTLs are 60 s with jitter; 5 s is the short-TTL fallback.

## 6. Fallback ladder — event spine down
From `docs/08-RISK-REGISTER.md`: take the rung at the decision deadline; each
rung still shows a DB change reaching the UI without a user refresh. Narrate the
rung — never pretend it is the rung above.

- **1. Debezium → Redpanda** — connector `FAILED` with a WAL/pgoutput error.
- **2. `pg_logical_slot_get_changes` poller** — slot or Debezium cannot start.
- **3. `LISTEN/NOTIFY` trigger** — slot creation blocked, or inserts matter.
- **4. 2 s polling endpoint** — the LISTEN connection cannot be held open.

**Rung 2** — create the slot once, poll every 500 ms, forward outbox inserts with
the KafkaJS producer above:

```sql
SELECT pg_create_logical_replication_slot('spine_fallback', 'test_decoding');
SELECT data FROM pg_logical_slot_get_changes('spine_fallback', NULL, 100);
```

Parsing is textual (`table public.outbox: INSERT: ...`); keep only outbox inserts. The slot advances as consumed, so a stalled poller retains WAL.

**Rung 3** — the trigger fires in the same transaction, so `NOTIFY` is delivered
on `COMMIT`. Payload is capped at 8000 bytes: send the id, fetch the row.

```sql
CREATE FUNCTION notify_outbox() RETURNS trigger AS $$
BEGIN
  PERFORM pg_notify('outbox', json_build_object('id', NEW.id)::text);
  RETURN NEW;
END $$ LANGUAGE plpgsql;

CREATE TRIGGER outbox_notify AFTER INSERT ON outbox
FOR EACH ROW EXECUTE FUNCTION notify_outbox();
```

One dedicated `pg` client holds `LISTEN outbox` (never a pooled transaction),
fetches each id and pushes the SSE frame.

**Rung 4** — `GET /api/events?since=<created_at>` reads `outbox` by
`outbox_created_at_idx`; the BFF polls every 2 s and emits the delta over SSE.
