import { z } from "zod";

/** Demo key for the legacy cage simulator; override in any real environment. */
export const DEFAULT_LEGACY_INGEST_KEY = "demo-legacy-cage-key";

/**
 * One place reads the environment. Everything else receives an AppConfig,
 * so a missing variable fails at boot, not on the first request.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1).default("postgres://resort:resort@localhost:5432/resort"),
  MONGO_URL: z.string().min(1).default("mongodb://localhost:27017/resort?replicaSet=rs0"),
  MONGO_DB: z.string().min(1).default("resort"),
  VALKEY_URL: z.string().min(1).default("redis://localhost:6379"),
  KAFKA_BROKERS: z.string().min(1).default("localhost:9092"),
  OTEL_EXPORTER_OTLP_ENDPOINT: z.string().url().optional(),
  OTEL_SERVICE_NAME: z.string().default("resort-local"),
  BFF_WEB_PORT: z.coerce.number().int().positive().default(4001),
  BFF_MOBILE_PORT: z.coerce.number().int().positive().default(4002),
  SESSION_SECRET: z.string().min(16).default("dev-only-change-me-0123456789abcdef"),
  QR_SIGNING_SECRET: z.string().min(16).default("dev-only-change-me-0123456789abcdef"),
  LEGACY_INGEST_KEY: z.string().min(8).default(DEFAULT_LEGACY_INGEST_KEY),
  /**
   * Read-through cache flag. Unset means on wherever Valkey is configured
   * (every environment has a default URL); tests default to off so a shared
   * Valkey cannot leak state between suites. Set CACHE_ENABLED=true to opt a
   * test into the real cache, or false to disable it in a deployment.
   */
  CACHE_ENABLED: z.enum(["true", "false"]).optional(),
});

type ParsedEnv = z.infer<typeof envSchema>;

export type AppConfig = Omit<ParsedEnv, "CACHE_ENABLED"> & { CACHE_ENABLED: boolean };

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid environment: ${issues}`);
  }
  const { CACHE_ENABLED, ...rest } = parsed.data;
  return {
    ...rest,
    CACHE_ENABLED: CACHE_ENABLED === undefined ? rest.NODE_ENV !== "test" : CACHE_ENABLED === "true",
  };
}

export function kafkaBrokers(config: AppConfig): string[] {
  return config.KAFKA_BROKERS.split(",")
    .map((b) => b.trim())
    .filter(Boolean);
}
