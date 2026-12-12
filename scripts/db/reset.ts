import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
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
  console.log("✔ database reset and migrated");
} finally {
  await sql.end();
}
