import { describe, expect, it } from "vitest";
import { createApp } from "./app.js";

describe("bff-mobile", () => {
  const app = createApp();

  it("serves versioned health", async () => {
    const res = await app.request("/api/v1/health");
    expect(res.status).toBe(200);
    const body = (await res.json()) as { api: string };
    expect(body.api).toBe("v1");
  });

  it("does not fake OpenAPI before P3", async () => {
    const res = await app.request("/docs");
    expect(res.status).toBe(501);
  });
});
