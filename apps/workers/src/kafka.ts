import { Kafka } from "kafkajs";
import type { KafkaMessage } from "kafkajs";

import { env } from "./env.js";
import type { DomainEvent, DomainTopic } from "./env.js";

export function createKafka(clientId: string): Kafka {
  return new Kafka({ clientId, brokers: env.brokers, enforceRequestTimeout: false });
}

/** Ensures the domain topics exist before any consumer subscribes. */
export async function ensureTopics(kafka: Kafka, topics: readonly string[]): Promise<void> {
  const admin = kafka.admin();
  await admin.connect();
  try {
    await admin.createTopics({
      waitForLeaders: true,
      topics: topics.map((topic) => ({ topic, numPartitions: 3, replicationFactor: 1 })),
    });
  } catch (error) {
    // TopicExists is expected on every restart.
    if (!String(error).includes("TOPIC_ALREADY_EXISTS")) throw error;
  } finally {
    await admin.disconnect();
  }
}

/** EventRouter delivers the payload object as the message value. */
export function parseEvent(topic: string, message: KafkaMessage): DomainEvent | null {
  if (!message.value) return null;
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(message.value.toString("utf8")) as Record<string, unknown>;
  } catch {
    return null;
  }

  // Tolerate the non-expanded shape ({ payload: "{\"...\"}" }) as well.
  if (typeof parsed.payload === "string") {
    try {
      parsed = JSON.parse(parsed.payload) as Record<string, unknown>;
    } catch {
      return null;
    }
  }

  const eventId =
    (typeof parsed.eventId === "string" && parsed.eventId) ||
    (typeof parsed.id === "string" && parsed.id) ||
    message.key?.toString("utf8") ||
    null;
  if (!eventId) return null;

  // Debezium's EventRouter emits the row with snake_case columns; older
  // fixtures use camelCase. Normalise both so the UI can label the event.
  const eventType =
    (typeof parsed.eventType === "string" && parsed.eventType) ||
    (typeof parsed.event_type === "string" && parsed.event_type) ||
    `${topic}.unknown`;

  return {
    eventId,
    type: eventType,
    topic,
    key: message.key?.toString("utf8") ?? null,
    payload: parsed,
    receivedAt: Date.now(),
  };
}

export type ConsumerHandle = {
  stop: () => Promise<void>;
};

export async function runConsumer(options: {
  groupId: string;
  topics: readonly DomainTopic[];
  handler: (event: DomainEvent) => Promise<void>;
}): Promise<ConsumerHandle> {
  const kafka = createKafka(`resort-${options.groupId}`);
  await ensureTopics(kafka, options.topics);

  const consumer = kafka.consumer({ groupId: options.groupId, sessionTimeout: 30_000 });
  await consumer.connect();
  await consumer.subscribe({ topics: [...options.topics], fromBeginning: false });

  await consumer.run({
    eachMessage: async ({ topic, message }) => {
      const event = parseEvent(topic, message);
      if (!event) return;
      await options.handler(event);
    },
  });

  return {
    stop: async () => {
      await consumer.disconnect();
    },
  };
}
