export { loadConfig, kafkaBrokers } from "./config.js";
export type { AppConfig } from "./config.js";

export * as schema from "./db/schema.js";
export { createDb, DEFAULT_DATABASE_URL } from "./db/client.js";
export type { Db, Sql } from "./db/client.js";

export { pickBoostBand, pickRule, pickThreshold, quoteEarn } from "./earn/quote.js";
export type {
  BoostBandInput,
  EarnQuote,
  EarnRuleInput,
  EarnThresholdInput,
  QuoteEarnInput,
} from "./earn/quote.js";

export { hashPassword, verifyPassword } from "./auth/password.js";

export const CORE_VERSION = "0.1.0";
