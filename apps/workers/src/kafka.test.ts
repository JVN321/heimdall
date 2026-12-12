import { describe, expect, it } from "vitest";

import { eventAgeSeconds, parseEvent, readTraceparent } from "./kafka.js";
import type { DomainEvent } from "./env.js";

function event(overrides: Partial<DomainEvent> = {}): DomainEvent {
  return {
    eventId: "evt-1",
    type: "wallet.credited",
    topic: "domain.wallet.v1",
    key: null,
    payload: {},
    receivedAt: Date.now(),
    ...overrides,
  };
}

describe("consumer trace propagation", () => {
  it("reads traceparent from a Kafka header as string, buffer or array", () => {
    const header = "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01";
    expect(readTraceparent(event(), { traceparent: header })).toBe(header);
    expect(readTraceparent(event(), { traceparent: Buffer.from(header) })).toBe(header);
    expect(readTraceparent(event(), { traceparent: [Buffer.from(header)] })).toBe(header);
  });

  it("falls back to the outbox payload and tolerates no context at all", () => {
    const header = "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01";
    expect(readTraceparent(event({ payload: { traceparent: header } }), undefined)).toBe(header);
    expect(readTraceparent(event(), undefined)).toBeUndefined();
    expect(readTraceparent(event({ payload: { traceparent: 42 } }), {})).toBeUndefined();
  });

  it("measures event age from occurredAt and ignores junk timestamps", () => {
    const occurredAt = new Date(Date.now() - 4_000).toISOString();
    const age = eventAgeSeconds(event({ payload: { occurredAt } }));
    expect(age).toBeGreaterThanOrEqual(3.5);
    expect(age).toBeLessThan(10);
    expect(eventAgeSeconds(event({ payload: { occurredAt: "not-a-date" } }))).toBeUndefined();
  });
});

describe("parseEvent", () => {
  it("normalises the EventRouter payload shape and rejects empty messages", () => {
    const parsed = parseEvent("domain.wallet.v1", {
      key: Buffer.from("key-1"),
      value: Buffer.from(JSON.stringify({ eventId: "evt-9", eventType: "wallet.credited", points: 50 })),
      timestamp: "0",
      attributes: 0,
      headers: {},
      offset: "0",
    });
    expect(parsed).toMatchObject({ eventId: "evt-9", type: "wallet.credited", key: "key-1" });
    expect(parseEvent("domain.wallet.v1", { key: null, value: null, timestamp: "0", attributes: 0, headers: {}, offset: "0" })).toBeNull();
  });
});
