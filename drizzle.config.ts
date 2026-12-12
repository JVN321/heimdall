import { defineConfig } from "drizzle-kit";

const url = process.env.DATABASE_URL ?? "postgres://resort:resort@localhost:5432/resort";

export default defineConfig({
  schema: "./packages/core/src/db/schema.ts",
  out: "./drizzle/migrations",
  dialect: "postgresql",
  dbCredentials: { url },
  strict: true,
  verbose: true,
});
