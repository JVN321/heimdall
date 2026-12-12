import { describe, expect, it } from "vitest";

import { currentTraceId, injectTraceparent, linkFromTraceparent, parseTraceparent, withSpan } from "./spans.js";

const TRACE_ID = "4bf92f3577b34da6a3ce929d0e0e4736";
const SPAN_ID = "00f067aa0ba902b7";

describe("traceparent propagation", () => {
  it("parses a valid W3C traceparent", () => {
    const parsed = parseTraceparent(`00-${TRACE_ID}-${SPAN_ID}-01`);
    expect(parsed).toEqual({
      traceId: TRACE_ID,
      spanId: SPAN_ID,
      traceFlags: 1,
      isRemote: true,
    });
  });

  it("rejects malformed, all-zero and version ff headers", () => {
    expect(parseTraceparent(undefined)).toBeUndefined();
    expect(parseTraceparent("garbage")).toBeUndefined();
    expect(parseTraceparent(`00-${TRACE_ID}-${SPAN_ID}`)).toBeUndefined();
    expect(parseTraceparent(`ff-${TRACE_ID}-${SPAN_ID}-01`)).toBeUndefined();
    expect(parseTraceparent(`00-${"0".repeat(32)}-${SPAN_ID}-01`)).toBeUndefined();
    expect(parseTraceparent(`00-${TRACE_ID}-${"0".repeat(16)}-01`)).toBeUndefined();
  });

  it("builds a producer link only when the header is valid", () => {
    expect(linkFromTraceparent(`00-${TRACE_ID}-${SPAN_ID}-01`)?.context).toMatchObject({
      traceId: TRACE_ID,
      spanId: SPAN_ID,
    });
    expect(linkFromTraceparent("nope")).toBeUndefined();
  });

  it("injects nothing and reports no trace id when no SDK is running", () => {
    expect(injectTraceparent()).toBeUndefined();
    expect(currentTraceId()).toBeUndefined();
  });
});

describe("withSpan", () => {
  it("runs the callback and returns its value without a provider", async () => {
    const result = await withSpan("test.operation", { "test.attribute": "yes" }, async () => 42);
    expect(result).toBe(42);
  });

  it("rethrows and lets the caller handle domain errors unchanged", async () => {
    await expect(
      withSpan("test.operation", {}, () => {
        throw new Error("domain said no");
      }),
    ).rejects.toThrow("domain said no");
  });
});
