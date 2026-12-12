import { describe, expect, it } from "vitest";

import { formatCoins, toDateTimeLocal } from "./format.js";

describe("toDateTimeLocal", () => {
  it("renders the browser wall clock without a timezone suffix", () => {
    const local = new Date(2026, 4, 3, 9, 5);
    expect(toDateTimeLocal(local.toISOString())).toBe("2026-05-03T09:05");
  });

  it("pads month, day, hour and minute", () => {
    const local = new Date(2026, 0, 2, 3, 4);
    expect(toDateTimeLocal(local.toISOString())).toBe("2026-01-02T03:04");
  });

  it("returns an empty value for junk so the input stays blank", () => {
    expect(toDateTimeLocal("not-a-date")).toBe("");
  });
});

describe("formatCoins", () => {
  it("keeps earn rates compact and drops trailing zeros", () => {
    expect(formatCoins(2)).toBe("2");
    expect(formatCoins(2.5)).toBe("2.5");
    expect(formatCoins(1.25)).toBe("1.25");
  });

  it("falls back to zero for a missing rate", () => {
    expect(formatCoins(Number.NaN)).toBe("0");
  });
});
