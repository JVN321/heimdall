import { describe, expect, it } from "vitest";

import {
  fetchPlayForecast,
  forecastCopy,
  forecastQueryKey,
  forecastState,
  formatClockTime,
  formatDuration,
  lineText,
  parseForecast,
  type Forecast,
} from "./forecast.js";

/** Built in local time so the printed clock is the same in every test timezone. */
const CAP_AT = new Date(2026, 11, 13, 21, 40);

const base: Forecast = {
  spendRateCentsPerHour: 4_100,
  rateWindowMinutes: 60,
  spentTodayCents: 31_200,
  dailyCapCents: 50_000,
  remainingCents: 18_800,
  minutesToCap: 130,
  projectedCapAt: CAP_AT.toISOString(),
  additionalPointsAtCap: 188,
  projectedPoints: 12_588,
  projectedTier: "GOLD",
  currentTier: "GOLD",
  nextTier: "PLATINUM",
  pointsToNextTier: 13_000,
  averageVisitPoints: 6_500,
  estimatedVisitsToNextTier: 2,
};

const texts = (forecast: Forecast, locked = false) =>
  forecastCopy(forecast, locked).lines.map(lineText);

describe("parseForecast", () => {
  it("accepts the full server shape", () => {
    expect(parseForecast({ ...base })).toEqual(base);
  });

  it("accepts the empty projection shape the server returns without rate or cap", () => {
    const empty = {
      ...base,
      spendRateCentsPerHour: 0,
      dailyCapCents: null,
      remainingCents: null,
      minutesToCap: null,
      projectedCapAt: null,
      additionalPointsAtCap: null,
      projectedPoints: null,
      projectedTier: null,
      nextTier: null,
      pointsToNextTier: 0,
      averageVisitPoints: 0,
      estimatedVisitsToNextTier: null,
    };
    expect(parseForecast(empty)).toEqual(empty);
  });

  it("rejects a malformed payload instead of rendering undefined", () => {
    expect(() => parseForecast(null)).toThrow();
    expect(() => parseForecast({ ...base, spendRateCentsPerHour: "4100" })).toThrow();
    expect(() => parseForecast({ ...base, spentTodayCents: 1.5 })).toThrow();
    expect(() => parseForecast({ ...base, minutesToCap: null })).not.toThrow();
    expect(() => parseForecast({ ...base, currentTier: null })).toThrow();
    expect(() => parseForecast({ ...base, currentTier: "" })).toThrow();
    expect(() => parseForecast({ ...base, nextTier: 3 })).toThrow();
    expect(() => parseForecast({ ...base, projectedCapAt: "not-a-date" })).toThrow();
    expect(() => parseForecast({ ...base, projectedCapAt: 1_766_000_000 })).toThrow();
  });

  it("never lets a missing required field through", () => {
    const { estimatedVisitsToNextTier: _drop, ...missing } = base;
    expect(() => parseForecast(missing)).toThrow();
  });

  it("throws the shared GraphQL error code so the card can degrade", () => {
    expect(() => parseForecast({})).toThrowError(
      expect.objectContaining({ code: "invalid_payload" }),
    );
  });
});

describe("forecastQueryKey", () => {
  it("sits under the limits prefix so a spend also refreshes it", () => {
    expect(forecastQueryKey("acc_1")).toEqual(["limits", "acc_1", "forecast"]);
    expect(forecastQueryKey("acc_1").slice(0, 2)).toEqual(["limits", "acc_1"]);
    expect(forecastQueryKey()[1]).toBe("self");
  });
});

describe("formatDuration", () => {
  it("prints hours and minutes, dropping a zero minute part", () => {
    expect(formatDuration(130)).toBe("2h 10m");
    expect(formatDuration(45)).toBe("45m");
    expect(formatDuration(60)).toBe("1h");
    expect(formatDuration(0)).toBe("0m");
  });
});

describe("formatClockTime", () => {
  it("prints the device-local 24-hour clock", () => {
    expect(formatClockTime(CAP_AT.toISOString())).toBe("21:40");
    expect(formatClockTime(new Date(2026, 0, 2, 9, 5).toISOString())).toBe("09:05");
    expect(formatClockTime("not-a-date")).toBe("--:--");
  });
});

describe("forecastState", () => {
  it("separates pace, no rate, no cap and reached", () => {
    expect(forecastState(base)).toBe("pace");
    expect(forecastState({ ...base, spendRateCentsPerHour: 0 })).toBe("no-rate");
    expect(forecastState({ ...base, dailyCapCents: null })).toBe("no-cap");
    expect(forecastState(base, true)).toBe("reached");
    expect(forecastState({ ...base, remainingCents: 0 })).toBe("reached");
    expect(forecastState({ ...base, minutesToCap: 0 })).toBe("reached");
  });
});

describe("forecastCopy", () => {
  it("states the rate, the clock and the remaining window", () => {
    expect(texts(base)[0]).toBe(
      "At your current pace (₹312 spent · ₹41/hour) you'll reach your ₹500 daily limit around 21:40 — about 2h 10m from now.",
    );
    expect(texts(base)[1]).toBe(
      "Estimated loyalty points by then: +188 (≈ 12,588 total) · Gold.",
    );
    expect(texts(base)[2]).toBe(
      "You need 13,000 more points for Platinum. At your recent play rate that is roughly 2 visits.",
    );
  });

  it("names a tier change instead of the flat tier", () => {
    expect(texts({ ...base, projectedTier: "PLATINUM" })[1]).toBe(
      "Estimated loyalty points by then: +188 (≈ 12,588 total) · moves to Platinum.",
    );
  });

  it("asks for a floor spend when no rate is recorded", () => {
    const copy = forecastCopy({
      ...base,
      spendRateCentsPerHour: 0,
      minutesToCap: null,
      projectedCapAt: null,
      additionalPointsAtCap: null,
      projectedPoints: null,
      projectedTier: null,
    });
    expect(copy.state).toBe("no-rate");
    expect(lineText(copy.lines[0]!)).toBe("Record a floor spend to see your pace.");
    expect(copy.lines.map((line) => line.id)).toEqual(["pace", "next-tier"]);
  });

  it("asks for a cap when none is set", () => {
    const copy = forecastCopy({
      ...base,
      dailyCapCents: null,
      remainingCents: null,
      minutesToCap: null,
      projectedCapAt: null,
      additionalPointsAtCap: null,
      projectedPoints: null,
      projectedTier: null,
    });
    expect(copy.state).toBe("no-cap");
    expect(lineText(copy.lines[0]!)).toBe("Set a daily cap to forecast when you'd reach it.");
  });

  it("closes the window when the account is locked or the cap is reached", () => {
    const locked = forecastCopy(base, true);
    expect(locked.state).toBe("reached");
    expect(lineText(locked.lines[0]!)).toBe(
      "Your daily limit is reached. Staff can unlock the account.",
    );
    expect(locked.lines.map((line) => line.id)).toEqual(["pace", "next-tier"]);

    const reached = forecastCopy({ ...base, remainingCents: 0, minutesToCap: 0 });
    expect(reached.state).toBe("reached");
  });

  it("drops the next-tier line at the top rung or without a visit estimate", () => {
    const topTier = forecastCopy({
      ...base,
      nextTier: null,
      pointsToNextTier: 0,
      estimatedVisitsToNextTier: null,
    });
    expect(topTier.lines.map((line) => line.id)).toEqual(["pace", "points"]);

    const noEstimate = forecastCopy({ ...base, estimatedVisitsToNextTier: null });
    expect(lineText(noEstimate.lines[2]!)).toBe("You need 13,000 more points for Platinum.");
  });

  it("uses the singular visit", () => {
    expect(texts({ ...base, estimatedVisitsToNextTier: 1 })[2]).toBe(
      "You need 13,000 more points for Platinum. At your recent play rate that is roughly 1 visit.",
    );
  });

  it("keeps a sentence when the server has a rate and cap but no projection", () => {
    expect(texts({ ...base, minutesToCap: null, projectedCapAt: null })[0]).toBe(
      "At your current pace (₹312 spent · ₹41/hour) you're closing in on your ₹500 daily limit.",
    );
  });
});

describe("fetchPlayForecast", () => {
  it("parses the playForecast field", async () => {
    const original = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ data: { playForecast: base } }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })) as typeof fetch;
    try {
      await expect(fetchPlayForecast()).resolves.toEqual(base);
    } finally {
      globalThis.fetch = original;
    }
  });
});
