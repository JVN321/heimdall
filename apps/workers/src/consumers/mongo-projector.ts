import { MongoClient } from "mongodb";
import type { Collection, Document } from "mongodb";

type AuditDoc = Document & { _id: string };

import { env } from "../env.js";
import { runConsumer } from "../kafka.js";
import type { ConsumerHandle } from "../kafka.js";

/**
 * Appends every domain event to a polymorphic audit log. `_id = eventId` makes
 * replay a no-op instead of a duplicate document.
 */
export async function startMongoProjector(): Promise<ConsumerHandle> {
  const client = new MongoClient(env.mongoUrl);
  await client.connect();
  const collection: Collection<AuditDoc> = client.db(env.mongoDb).collection("resort_event_logs");
  await collection.createIndex({ type: 1, createdAt: -1 });

  const handle = await runConsumer({
    groupId: "mongo-projector",
    topics: [
      "domain.account.v1",
      "domain.wallet.v1",
      "domain.reservation.v1",
      "domain.limit.v1",
      "domain.cage.v1",
      "domain.show.v1",
      "domain.property.v1",
      "domain.tier.v1",
      "domain.perk.v1",
    ],
    handler: async (event) => {
      try {
        await collection.insertOne({
          _id: event.eventId,
          type: event.type,
          topic: event.topic,
          key: event.key,
          payload: event.payload,
          createdAt: new Date(),
        });
      } catch (error) {
        if ((error as { code?: number }).code !== 11000) throw error;
      }

      console.log(
        JSON.stringify({
          level: "info",
          worker: "mongo-projector",
          eventId: event.eventId,
          type: event.type,
        }),
      );
    },
  });

  return {
    stop: async () => {
      await handle.stop();
      await client.close();
    },
  };
}
