import { describe, expect, it } from "vitest";
import { kafkaBrokers, loadConfig } from "./config.js";

describe("loadConfig", () => {
  it("fills local defaults without requiring a .env", () => {
    const config = loadConfig({});
    expect(config.BFF_WEB_PORT).toBe(4001);
    expect(config.DATABASE_URL).toContain("localhost:5432");
    expect(config.OTEL_EXPORTER_OTLP_ENDPOINT).toBeUndefined();
  });

  it("coerces ports from strings (docker env style)", () => {
    const config = loadConfig({ BFF_MOBILE_PORT: "4102" });
    expect(config.BFF_MOBILE_PORT).toBe(4102);
  });

  it("rejects an invalid NODE_ENV instead of guessing", () => {
    expect(() => loadConfig({ NODE_ENV: "staging" })).toThrow(/Invalid environment/);
  });

  it("splits broker lists", () => {
    const config = loadConfig({ KAFKA_BROKERS: "a:9092, b:9092" });
    expect(kafkaBrokers(config)).toEqual(["a:9092", "b:9092"]);
  });
});
