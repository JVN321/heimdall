export const env = {
  brokers: (process.env.KAFKA_BROKERS ?? "localhost:9092").split(",").map((b) => b.trim()),
  mongoUrl: process.env.MONGO_URL ?? "mongodb://localhost:27017/resort?replicaSet=rs0",
  mongoDb: process.env.MONGO_DB ?? "resort",
  valkeyUrl: process.env.VALKEY_URL ?? "redis://localhost:6379",
  ssePort: Number(process.env.SSE_PORT ?? 4010),
  legacySoapUrl: process.env.LEGACY_SOAP_URL ?? "http://localhost:8090/cage",
} as const;

export const DOMAIN_TOPICS = [
  "domain.account.v1",
  "domain.wallet.v1",
  "domain.reservation.v1",
  "domain.limit.v1",
  "domain.cage.v1",
  "domain.show.v1",
  "domain.property.v1",
  "domain.tier.v1",
  "domain.perk.v1",
] as const;

export type DomainTopic = (typeof DOMAIN_TOPICS)[number];

/** Shape emitted by the Debezium EventRouter (payload expanded, eventId inside). */
export type DomainEvent = {
  eventId: string;
  type: string;
  topic: string;
  key: string | null;
  payload: Record<string, unknown>;
  receivedAt: number;
};
