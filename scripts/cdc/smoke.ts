import { randomUUID } from "node:crypto";

import { Kafka } from "kafkajs";
import { MongoClient } from "mongodb";
import type { Document } from "mongodb";
import postgres from "postgres";
import Redis from "ioredis";

/**
 * End-to-end CDC proof:
 *   outbox INSERT -> Debezium -> domain.wallet.v1 -> valkey invalidation + mongo log.
 * Prints measured latency; exits non-zero if any hop misses its deadline.
 */
const DATABASE_URL = process.env.DATABASE_URL ?? "postgres://resort:resort@localhost:5432/resort";
const BROKERS = (process.env.KAFKA_BROKERS ?? "localhost:9092").split(",").map((b) => b.trim());
const MONGO_URL = process.env.MONGO_URL ?? "mongodb://localhost:27017/resort?replicaSet=rs0";
const VALKEY_URL = process.env.VALKEY_URL ?? "redis://localhost:6379";

const TIMEOUT_MS = 15_000;
const eventId = randomUUID();
const accountId = `smoke-${eventId.slice(0, 8)}`;

function nowMs(): number {
  return Date.now();
}

function deadline<T>(promise: Promise<T>, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`${label} timed out after ${TIMEOUT_MS}ms`)), TIMEOUT_MS),
    ),
  ]);
}

const sql = postgres(DATABASE_URL, { max: 1 });
const redis = new Redis(VALKEY_URL, { maxRetriesPerRequest: 2 });
const mongo = new MongoClient(MONGO_URL);
const kafka = new Kafka({ clientId: "resort-smoke", brokers: BROKERS });

let passed = 0;
let consumer: ReturnType<typeof kafka.consumer> | undefined;

async function main(): Promise<void> {
  await mongo.connect();
  const audit = mongo.db(process.env.MONGO_DB ?? "resort").collection<Document & { _id: string }>("resort_event_logs");

  await redis.set(`wallet:${accountId}:v1`, "stale", "EX", 120);

  const activeConsumer = kafka.consumer({ groupId: `smoke-${Date.now()}` });
  consumer = activeConsumer;
  await activeConsumer.connect();
  await activeConsumer.subscribe({ topic: "domain.wallet.v1", fromBeginning: true });

  const seen = deadline(
    new Promise<{ at: number; payload: Record<string, unknown> }>((resolve) => {
      void activeConsumer.run({
        eachMessage: async ({ message }) => {
          if (!message.value) return;
          let parsed: Record<string, unknown>;
          try {
            parsed = JSON.parse(message.value.toString("utf8")) as Record<string, unknown>;
          } catch {
            return;
          }
          if (parsed.eventId === eventId) resolve({ at: nowMs(), payload: parsed });
        },
      });
    }),
    "kafka delivery",
  );

  await new Promise((r) => setTimeout(r, 500)); // let the consumer join the group
  const insertedAt = nowMs();
  const occurredAt = new Date(insertedAt).toISOString();

  await sql`
    insert into outbox (id, aggregate_type, aggregate_id, event_type, payload)
    values (${eventId}, 'wallet', ${accountId}, 'wallet.smoke',
            ${sql.json({ eventId, eventType: "wallet.smoke", aggregateType: "wallet", smoke: true, accountId, occurredAt, points: 1 })})
  `;

  const delivered = await seen;
  console.log(`✔ Debezium -> Redpanda  ${delivered.at - insertedAt}ms  topic=domain.wallet.v1`);
  if (delivered.at - insertedAt < 1_000) passed += 1;
  else throw new Error(`CDC latency ${delivered.at - insertedAt}ms exceeds 1000ms`);

  const auditSeen = await deadline(
    (async () => {
      for (;;) {
        const doc = await audit.findOne({ _id: eventId });
        if (doc) return doc;
        await new Promise((r) => setTimeout(r, 100));
      }
    })(),
    "mongo projection",
  );
  console.log(`✔ mongo-projector  _id=${String(auditSeen._id)}  type=${String(auditSeen.type)}`);
  passed += 1;

  await deadline(
    (async () => {
      for (;;) {
        const value = await redis.get(`wallet:${accountId}:v1`);
        if (value === null) return;
        await new Promise((r) => setTimeout(r, 100));
      }
    })(),
    "valkey invalidation",
  );
  console.log(`✔ valkey-invalidator  deleted wallet:${accountId}:v1`);
  passed += 1;

  await activeConsumer.disconnect();
  await sql`delete from outbox where id = ${eventId}`;
  await audit.deleteOne({ _id: eventId });
}

try {
  await main();
  console.log(`\n✔ CDC smoke passed (${passed}/3 hops)`);
} catch (error) {
  console.error(`✘ CDC smoke failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  await consumer?.disconnect().catch(() => undefined);
  await redis.quit();
  await mongo.close();
  await sql.end();
  process.exit(process.exitCode ?? 0);
}
