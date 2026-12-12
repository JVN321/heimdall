import { afterEach, describe, expect, it } from "vitest";

import { resetMetrics, initMetrics, metricsSnapshot } from "./metrics.js";
import { recordDomainEvent } from "./events.js";

describe("recordDomainEvent", () => {
  afterEach(() => resetMetrics());

  it("sums wallet points, not wallet events", () => {
    initMetrics({ serviceName: "workers", telemetryEnabled: false });
    recordDomainEvent({ type: "wallet.credited", payload: { points: 120, source: "SHOW" } });
    recordDomainEvent({ type: "wallet.credited", payload: { points: "80", source: "DINING" } });

    const snapshot = metricsSnapshot();
    expect(snapshot.counters["wallet.points.credited"]).toBe(200);
    expect(snapshot.labels["wallet.points.credited"]).toEqual({
      "wallet.source=DINING": 80,
      "wallet.source=SHOW": 120,
    });
  });

  it("maps reservation and limit events to their counters", () => {
    initMetrics({ serviceName: "workers", telemetryEnabled: false });
    recordDomainEvent({ type: "reservation.created", payload: { seats: 2 } });
    recordDomainEvent({ type: "reservation.checked_in", payload: { seats: 2 } });
    recordDomainEvent({ type: "reservation.cancelled", payload: {} });
    recordDomainEvent({ type: "limit.locked", payload: {} });
    recordDomainEvent({ type: "limit.updated", payload: {} });

    const snapshot = metricsSnapshot();
    expect(snapshot.counters["booking.reservations"]).toBe(3);
    expect(snapshot.counters["limit.lock.events"]).toBe(2);
    expect(snapshot.labels["booking.reservations"]).toMatchObject({
      "reservation.seats=2,reservation.status=created": 1,
      "reservation.seats=2,reservation.status=checked_in": 1,
      "reservation.status=cancelled": 1,
    });
  });

  it("ignores unknown types and malformed payloads without throwing", () => {
    initMetrics({ serviceName: "workers", telemetryEnabled: false });
    expect(() => recordDomainEvent({ type: "show.updated", payload: {} })).not.toThrow();
    expect(() =>
      recordDomainEvent({ type: "wallet.credited", payload: { points: "not-a-number" } }),
    ).not.toThrow();
    expect(metricsSnapshot().counters["wallet.points.credited"]).toBeUndefined();
  });

  it("is a no-op before init so unit tests never need telemetry", () => {
    resetMetrics();
    expect(() =>
      recordDomainEvent({ type: "wallet.credited", payload: { points: 10, source: "SHOW" } }),
    ).not.toThrow();
    expect(metricsSnapshot().counters).toEqual({});
  });
});
