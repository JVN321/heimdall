import { randomUUID } from "node:crypto";

import { injectTraceparent } from "@resort/observability";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import type * as schema from "../db/schema.js";
import { outbox } from "../db/schema.js";

export type Db = PostgresJsDatabase<typeof schema>;

/** A pooled connection or an open transaction — services accept either. */
export type DbOrTx = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];

export type OutboxEvent = {
  aggregateType:
    | "account"
    | "wallet"
    | "reservation"
    | "limit"
    | "property"
    | "cage"
    | "show"
    | "tier"
    | "perk";
  aggregateId: string;
  eventType: string;
  payload: Record<string, unknown>;
};

/**
 * The only way a domain write announces itself. Must be called with the same
 * transaction handle as the write it describes.
 *
 * The row id is reused as `payload.eventId` so every consumer can dedupe
 * without knowing the table, and `occurredAt` makes CDC lag measurable.
 */
export async function writeOutbox(exec: DbOrTx, event: OutboxEvent): Promise<string> {
  const eventId = randomUUID();
  const traceparent = injectTraceparent();
  await exec.insert(outbox).values({
    id: eventId,
    aggregateType: event.aggregateType,
    aggregateId: event.aggregateId,
    eventType: event.eventType,
    // `eventType` is repeated inside the payload because Debezium's EventRouter
    // expands the JSON payload and drops the column from the message value; the
    // SSE/invalidator consumers read the value, not the Kafka header.
    payload: {
      ...event.payload,
      eventId,
      eventType: event.eventType,
      occurredAt: new Date().toISOString(),
      // The worker links its consumer span back to this request.
      ...(traceparent === undefined ? {} : { traceparent }),
    },
  });
  return eventId;
}
