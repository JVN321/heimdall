import { afterEach, describe, expect, it } from "vitest";

import { resetMetrics } from "./metrics.js";
import { initTelemetry, telemetryHandle } from "./telemetry.js";

afterEach(async () => {
  await telemetryHandle()?.shutdown();
  resetMetrics();
});

describe("initTelemetry", () => {
  it("stays off — no SDK, no exporter — when no endpoint is configured", () => {
    const telemetry = initTelemetry({ serviceName: "bff-web" });
    expect(telemetry.enabled).toBe(false);
    expect(telemetry.endpoint).toBeUndefined();
    expect(typeof telemetry.shutdown).toBe("function");
  });

  it("is idempotent per process", () => {
    const first = initTelemetry({ serviceName: "bff-web" });
    const second = initTelemetry({ serviceName: "bff-mobile" });
    expect(second).toBe(first);
    expect(second.serviceName).toBe("bff-web");
  });

  it("can be shut down and re-initialised (tests and graceful exit)", async () => {
    const first = initTelemetry({ serviceName: "workers" });
    await first.shutdown();
    expect(telemetryHandle()).toBeUndefined();
    const second = initTelemetry({ serviceName: "workers" });
    expect(second.enabled).toBe(false);
  });
});
