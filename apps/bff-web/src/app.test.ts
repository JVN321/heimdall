import { describe, expect, it } from "vitest";
import { createApp } from "./app.js";

describe("bff-web", () => {
  const app = createApp();

  it("reports health with a request id", async () => {
    const res = await app.request("/healthz");
    expect(res.status).toBe(200);
    expect(res.headers.get("x-request-id")).toBeTruthy();
    const body = (await res.json()) as { status: string; service: string };
    expect(body.status).toBe("ok");
    expect(body.service).toBe("bff-web");
  });

  it("keeps the request id the caller supplied", async () => {
    const res = await app.request("/healthz", { headers: { "x-request-id": "test-123" } });
    expect(res.headers.get("x-request-id")).toBe("test-123");
  });

  it("fails GraphQL loudly until P3 instead of pretending to work", async () => {
    const res = await app.request("/graphql", { method: "POST" });
    expect(res.status).toBe(501);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe("not_implemented");
  });
});
