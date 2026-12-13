/**
 * The four consumers of the event spine. Each subscribes to every domain topic
 * and reacts independently — no worker calls another worker.
 */
export const WORKERS = [
  "valkey-invalidator",
  "mongo-projector",
  "sse-fanout",
  "legacy-settler",
] as const;

export type WorkerName = (typeof WORKERS)[number];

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
  "domain.dlq.v1",
] as const;

export type DomainTopic = (typeof DOMAIN_TOPICS)[number];

export function workerTopics(name: WorkerName): readonly DomainTopic[] {
  switch (name) {
    case "valkey-invalidator":
      return DOMAIN_TOPICS.filter((t) => t !== "domain.dlq.v1");
    case "sse-fanout":
      return DOMAIN_TOPICS.filter((t) => t !== "domain.dlq.v1");
    case "legacy-settler":
      return ["domain.wallet.v1", "domain.dlq.v1"];
    case "mongo-projector":
      return DOMAIN_TOPICS.filter((t) => t !== "domain.dlq.v1");
  }
}
