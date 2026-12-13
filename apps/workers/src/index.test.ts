import { describe, expect, it } from "vitest";

import { WORKERS, workerTopics } from "./index.js";

describe("worker routing", () => {
  it("never subscribes a projector to the DLQ", () => {
    expect(workerTopics("mongo-projector")).not.toContain("domain.dlq.v1");
  });

  it("only the settler consumes wallet + dlq", () => {
    expect(workerTopics("legacy-settler")).toEqual(["domain.wallet.v1", "domain.dlq.v1"]);
  });

  it("publishes a topic list covering every domain aggregate", () => {
    const all = new Set(WORKERS.flatMap((w) => workerTopics(w)));
    for (const topic of ["domain.wallet.v1", "domain.limit.v1", "domain.property.v1"] as const) {
      expect(all.has(topic)).toBe(true);
    }
  });

  it("routes venue events to every non-settler consumer", () => {
    for (const worker of ["valkey-invalidator", "mongo-projector", "sse-fanout"] as const) {
      expect(workerTopics(worker)).toContain("domain.show.v1");
    }
  });

  it("routes tier-program events to every non-settler consumer", () => {
    for (const worker of ["valkey-invalidator", "mongo-projector", "sse-fanout"] as const) {
      expect(workerTopics(worker)).toContain("domain.tier.v1");
    }
  });

  it("routes perk-voucher events to every non-settler consumer", () => {
    for (const worker of ["valkey-invalidator", "mongo-projector", "sse-fanout"] as const) {
      expect(workerTopics(worker)).toContain("domain.perk.v1");
    }
    expect(workerTopics("legacy-settler")).not.toContain("domain.perk.v1");
  });
});
