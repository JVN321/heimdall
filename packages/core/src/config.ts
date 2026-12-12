import { z } from "zod";

/**
 * One place reads the environment. Everything else receives an AppConfig,
 * so a missing variable fails at boot, not on the first request.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z
    .string()
    .min(1)
    .default("postgres://resort:resort@localhost:5432/resort"),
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
});

export type AppConfig = z.infer<typeof envSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid environment: ${issues}`);
  }
  return parsed.data;
}

export function kafkaBrokers(config: AppConfig): string[] {
  return config.KAFKA_BROKERS.split(",").map((b) => b.trim()).filter(Boolean);
}
