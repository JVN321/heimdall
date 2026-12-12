import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import type * as schema from "../db/schema.js";
import { outbox } from "../db/schema.js";

export type Db = PostgresJsDatabase<typeof schema>;

/** A pooled connection or an open transaction — services accept either. */
export type DbOrTx = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];

export type OutboxEvent = {
  aggregateType: "account" | "wallet" | "reservation" | "limit" | "property" | "cage";
  aggregateId: string;
  eventType: string;
  payload: Record<string, unknown>;
};

/**
 * The only way a domain write announces itself. Must be called with the same
 * transaction handle as the write it describes.
 */
export async function writeOutbox(exec: DbOrTx, event: OutboxEvent): Promise<void> {
  await exec.insert(outbox).values({
    aggregateType: event.aggregateType,
    aggregateId: event.aggregateId,
    eventType: event.eventType,
    payload: event.payload,
  });
}
