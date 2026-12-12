import { Kafka } from "kafkajs";
import type { KafkaMessage } from "kafkajs";
import {
  linkFromTraceparent,
  recordKafkaConsume,
  withSpan,
} from "@resort/observability";

import { env } from "./env.js";
import type { DomainEvent, DomainTopic } from "./env.js";

type MessageHeaders = KafkaMessage["headers"];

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

function headerValue(headers: MessageHeaders, name: string): string | undefined {
  const raw = headers?.[name];
  if (raw === undefined) return undefined;
  if (Array.isArray(raw)) {
    const first = raw[0];
    return first === undefined ? undefined : first.toString("utf8");
  }
  return raw.toString("utf8");
}

/**
 * Producers that understand OTel put `traceparent` on the Kafka header;
 * core can alternatively copy it into the outbox payload. Both are accepted,
 * and a missing header simply yields an unlinked consumer span.
 */
export function readTraceparent(event: DomainEvent, headers: MessageHeaders): string | undefined {
  const fromHeader = headerValue(headers, "traceparent");
  if (fromHeader) return fromHeader;
  return typeof event.payload.traceparent === "string" ? event.payload.traceparent : undefined;
}

export function eventAgeSeconds(event: DomainEvent): number | undefined {
  const occurredAt = typeof event.payload.occurredAt === "string" ? Date.parse(event.payload.occurredAt) : Number.NaN;
  if (!Number.isFinite(occurredAt)) return undefined;
  return Math.max(0, (Date.now() - occurredAt) / 1000);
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

      const link = linkFromTraceparent(readTraceparent(event, message.headers));
      const startedAt = performance.now();

      // One span per consumed message; children (Mongo insert, Valkey scan,
      // SOAP POST) nest under it via the active context. A producer link is
      // emitted when the outbox carried a traceparent, never as a fake parent.
      await withSpan(
        `kafka.consume ${topic}`,
        {
          "messaging.system": "kafka",
          "messaging.operation.type": "process",
          "messaging.destination.name": topic,
          "messaging.consumer.group.name": options.groupId,
          "messaging.message.id": event.eventId,
          "heimdall.event.type": event.type,
        },
        () => options.handler(event),
        { kind: "consumer", links: link ? [link] : [] },
      );

      const age = eventAgeSeconds(event);
      recordKafkaConsume({
        topic,
        groupId: options.groupId,
        durationMs: performance.now() - startedAt,
        eventAgeSeconds: age ?? Number.NaN,
      });
    },
  });

  return {
    stop: async () => {
      await consumer.disconnect();
    },
  };
}
