import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import Redis from "ioredis";
import { MongoClient } from "mongodb";
import postgres from "postgres";

import { DEFAULT_DATABASE_URL } from "../../packages/core/src/db/client.js";

/** Drop + recreate `public`, then replay every migration. Never run in prod. */
const url = process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL;
const sql = postgres(url, { max: 1, onnotice: () => undefined });

try {
  console.log("› dropping schemas");
  await sql.unsafe(
    "DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public; DROP SCHEMA IF EXISTS drizzle CASCADE;",
  );
  console.log("› applying migrations");
  await migrate(drizzle(sql), { migrationsFolder: "drizzle/migrations" });

  // A schema rebuild drops the tables inside the CDC publication, leaving it
  // empty. Re-point it at the outbox so Debezium keeps streaming after a reset.
  console.log("› re-arming CDC publication");
  await sql.unsafe(`
    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'resort_publication') THEN
        CREATE PUBLICATION resort_publication FOR TABLE outbox;
      ELSE
        ALTER PUBLICATION resort_publication SET TABLE outbox;
      END IF;
    END $$;
  `);

  // Mongo is a projection, not the source of truth. Clear it too so a reset
  // cannot replay audit rows from an earlier demo into the current log.
  const mongoUrl =
    process.env.MONGO_URL ?? "mongodb://localhost:27017/resort?replicaSet=rs0";
  const mongoDb = process.env.MONGO_DB ?? "resort";
  const client = new MongoClient(mongoUrl, { serverSelectionTimeoutMS: 1500 });
  try {
    await client.connect();
    await client.db(mongoDb).collection("resort_event_logs").deleteMany({});
    console.log("› cleared Mongo event log");
  } catch {
    console.log("› Mongo unavailable; event log left as-is");
  } finally {
    await client.close().catch(() => undefined);
  }

  // Cache keys are derived from property/account ids that change on reset.
  // Flush the demo cache so a fresh seed can never be served stale analytics.
  const redis = new Redis(process.env.VALKEY_URL ?? "redis://localhost:6379", {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
  });
  try {
    await redis.connect();
    await redis.flushdb();
    console.log("› flushed Valkey cache");
  } catch {
    console.log("› Valkey unavailable; cache left as-is");
  } finally {
    redis.disconnect();
  }

  console.log("✔ database reset and migrated");
} finally {
  await sql.end();
}
