import { afterEach, describe, expect, it } from "vitest";

import { initMetrics, metricsSnapshot, recordHttpRequest, recordKafkaConsume, resetMetrics, setSseClients } from "./metrics.js";

describe("metrics registry", () => {
  afterEach(() => resetMetrics());

  it("summarises HTTP duration and counts by normalized labels", () => {
    initMetrics({ serviceName: "bff-web", telemetryEnabled: false });
    for (const durationMs of [10, 20, 30, 40, 50]) {
      recordHttpRequest({ method: "GET", route: "/healthz", status: 200, durationMs });
    }

    const snapshot = metricsSnapshot();
    expect(snapshot.service).toBe("bff-web");
    expect(snapshot.telemetryEnabled).toBe(false);
    expect(snapshot.counters["http.server.requests"]).toBe(5);
    expect(snapshot.http).toMatchObject({ count: 5, p50Ms: 30, p95Ms: 50, maxMs: 50 });
    expect(snapshot.labels["http.server.requests"]).toEqual({
      "http.request.method=GET,http.response.status_code=200,http.route=/healthz": 5,
    });
  });

  it("keeps the latest consumer age and SSE client count as gauges", () => {
    initMetrics({ serviceName: "workers", telemetryEnabled: false });
    recordKafkaConsume({ topic: "domain.wallet.v1", groupId: "metrics", durationMs: 2, eventAgeSeconds: 7.4 });
    setSseClients(3);

    const snapshot = metricsSnapshot();
    expect(snapshot.counters["kafka.messages.consumed"]).toBe(1);
    expect(snapshot.gauges["kafka.event.age"]).toBe(7);
    expect(snapshot.gauges["sse.clients"]).toBe(3);
  });

  it("does not grow labels without bound", () => {
    initMetrics({ serviceName: "bff-web", telemetryEnabled: false });
    for (let index = 0; index < 500; index += 1) {
      recordHttpRequest({ method: "GET", route: `/route-${index}`, status: 200, durationMs: 1 });
    }
    const labels = metricsSnapshot().labels["http.server.requests"] ?? {};
    expect(Object.keys(labels).length).toBeLessThanOrEqual(200);
  });
});
