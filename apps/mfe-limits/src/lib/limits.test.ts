import { describe, expect, it } from "vitest";

import {
  isCapReached,
  limitsQueryKey,
  parseLimits,
  spendPercent,
  topUpBlockReason,
} from "./limits.js";

const base = {
  dailyCapCents: 50_000,
  spentTodayCents: 18_500,
  sessionLimitMinutes: 90,
  locked: false,
};

describe("parseLimits", () => {
  it("accepts the server shape including nullable caps", () => {
    expect(parseLimits(base)).toEqual(base);
    expect(
      parseLimits({ ...base, dailyCapCents: null, sessionLimitMinutes: null }),
    ).toMatchObject({ dailyCapCents: null, sessionLimitMinutes: null });
  });

  it("rejects a malformed payload instead of rendering undefined", () => {
    expect(() => parseLimits({ ...base, locked: "no" })).toThrow();
    expect(() => parseLimits({ ...base, spentTodayCents: 1.5 })).toThrow();
    expect(() => parseLimits(null)).toThrow();
  });
});

describe("limit guards", () => {
  it("treats reaching the cap as locked", () => {
    expect(isCapReached(base)).toBe(false);
    expect(isCapReached({ ...base, spentTodayCents: 50_000 })).toBe(true);
    expect(isCapReached({ ...base, dailyCapCents: null, spentTodayCents: 999_999 })).toBe(false);
  });

  it("computes the spend meter", () => {
    expect(spendPercent(base)).toBe(37);
    expect(spendPercent({ ...base, dailyCapCents: null })).toBe(0);
    expect(spendPercent({ ...base, dailyCapCents: 0 })).toBe(100);
  });

  it("explains why a top-up is blocked, server-first", () => {
    expect(topUpBlockReason(base)).toBeNull();
    expect(topUpBlockReason({ ...base, locked: true })).toContain("self_exclusion_or_lock");
    expect(topUpBlockReason({ ...base, spentTodayCents: 50_000 })).toContain(
      "daily_cap_reached",
    );
  });

  it("keeps account-scoped query keys but stays invalidatable by prefix", () => {
    expect(limitsQueryKey("acc_1")).toEqual(["limits", "acc_1"]);
    expect(limitsQueryKey()[0]).toBe("limits");
  });
});
