import { recordDomainEvent } from "@resort/observability";

import { DOMAIN_TOPICS } from "../env.js";
import { runConsumer } from "../kafka.js";
import type { ConsumerHandle } from "../kafka.js";

/**
 * Observability tap: the only consumer that turns domain events into metric
 * increments. It has no side effects beyond in-process counters, so a replay
 * of a topic cannot double-write anything. Counting here (not in the BFF) means
 * web, mobile and the legacy cage ingress all land on the same counters.
 */
export async function startMetricsConsumer(): Promise<ConsumerHandle> {
  return runConsumer({
    groupId: "metrics",
    topics: DOMAIN_TOPICS,
    handler: async (event) => {
      recordDomainEvent({ type: event.type, payload: event.payload });
    },
  });
}
