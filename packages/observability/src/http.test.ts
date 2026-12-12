import { afterEach, describe, expect, it } from "vitest";

import { instrumentFetch, routeForPath } from "./http.js";
import { initMetrics, metricsSnapshot, resetMetrics } from "./metrics.js";

describe("routeForPath", () => {
  it("keeps static routes and collapses ids", () => {
    expect(routeForPath("/graphql")).toBe("/graphql");
    expect(routeForPath("/")).toBe("/");
    expect(routeForPath("/api/v1/reservations/8d1e8f50-0000-4000-8000-000000000001/check-in")).toBe(
      "/api/v1/reservations/:id/check-in",
    );
    expect(routeForPath("/api/v1/accounts/42/wallet")).toBe("/api/v1/accounts/:id/wallet");
  });
});

describe("instrumentFetch", () => {
  afterEach(() => resetMetrics());

  it("answers /metrics with the snapshot and does not count the scrape", async () => {
    initMetrics({ serviceName: "bff-web", telemetryEnabled: false });
    const wrapped = instrumentFetch(() => new Response("ok"), { serviceName: "bff-web" });

    const response = await wrapped(new Request("http://localhost:4001/metrics"));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    const body = (await response.json()) as { service: string };
    expect(body.service).toBe("bff-web");
    expect(metricsSnapshot().counters["http.server.requests"]).toBeUndefined();
  });

  it("records method, route and status for a normal request", async () => {
    initMetrics({ serviceName: "bff-web", telemetryEnabled: false });
    const wrapped = instrumentFetch(() => new Response("ok", { status: 201 }), { serviceName: "bff-web" });

    await wrapped(new Request("http://localhost:4001/graphql", { method: "POST" }));

    const snapshot = metricsSnapshot();
    expect(snapshot.counters["http.server.requests"]).toBe(1);
    expect(snapshot.labels["http.server.requests"]).toEqual({
      "http.request.method=POST,http.response.status_code=201,http.route=/graphql": 1,
    });
  });

  it("records a 500 and rethrows when the app fails", async () => {
    initMetrics({ serviceName: "bff-web", telemetryEnabled: false });
    const wrapped = instrumentFetch(
      () => {
        throw new Error("boom");
      },
      { serviceName: "bff-web" },
    );

    await expect(wrapped(new Request("http://localhost:4001/healthz"))).rejects.toThrow("boom");
    expect(metricsSnapshot().labels["http.server.requests"]).toEqual({
      "http.request.method=GET,http.response.status_code=500,http.route=/healthz": 1,
    });
  });
});
