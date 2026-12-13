import { describe, expect, it } from "vitest";

import {
  sortTiersAscending,
  tierMemberCountLabel,
  tierTitle,
  validateTierDraft,
  type LoyaltyTier,
} from "./admin.js";

function tier(id: string, name: string, minTierCredits: number, memberCount = 0): LoyaltyTier {
  return { id, name, minTierCredits, memberCount };
}

const LADDER: readonly LoyaltyTier[] = [
  tier("t1", "SILVER", 0, 12),
  tier("t2", "GOLD", 25_000, 4),
  tier("t3", "PLATINUM", 75_000, 1),
];

describe("sortTiersAscending", () => {
  it("orders rungs by threshold and leaves the input untouched", () => {
    const input = [
      tier("c", "CHAIRMAN", 200_000),
      tier("a", "SILVER", 0),
      tier("b", "GOLD", 25_000),
    ];

    expect(sortTiersAscending(input).map((entry) => entry.name)).toEqual([
      "SILVER",
      "GOLD",
      "CHAIRMAN",
    ]);
    expect(input.map((entry) => entry.name)).toEqual(["CHAIRMAN", "SILVER", "GOLD"]);
  });
});

describe("tierTitle", () => {
  it("title-cases stored names for display", () => {
    expect(tierTitle("SILVER")).toBe("Silver");
    expect(tierTitle("  chairman's   circle ")).toBe("Chairman's Circle");
  });
});

describe("tierMemberCountLabel", () => {
  it("pluralises and groups in en-IN", () => {
    expect(tierMemberCountLabel(1)).toBe("1 member");
    expect(tierMemberCountLabel(1_204)).toBe("1,204 members");
    expect(tierMemberCountLabel(0)).toBe("0 members");
  });
});

describe("validateTierDraft", () => {
  it("accepts a new rung and trims its name", () => {
    expect(validateTierDraft({ name: " Ambassador ", threshold: "500000" }, LADDER)).toEqual({
      ok: true,
      name: "Ambassador",
      minTierCredits: 500_000,
    });
  });

  it("rejects a duplicate threshold", () => {
    expect(validateTierDraft({ name: "Ambassador", threshold: "25000" }, LADDER)).toEqual({
      ok: false,
      nameError: null,
      thresholdError: "Another tier already starts at this threshold.",
    });
  });

  it("rejects a duplicate name regardless of case", () => {
    expect(validateTierDraft({ name: "gold", threshold: "50000" }, LADDER)).toEqual({
      ok: false,
      nameError: "Another tier already uses this name.",
      thresholdError: null,
    });
  });

  it("rejects short names, fractions and negatives", () => {
    expect(validateTierDraft({ name: "X", threshold: "1000" }, LADDER)).toEqual({
      ok: false,
      nameError: "Name must be 2–32 characters.",
      thresholdError: null,
    });
    expect(validateTierDraft({ name: "Ambassador", threshold: "1000.5" }, LADDER)).toMatchObject({
      ok: false,
      thresholdError: "Threshold must be a whole number of points.",
    });
    expect(validateTierDraft({ name: "Ambassador", threshold: "-1" }, LADDER)).toEqual({
      ok: false,
      nameError: null,
      thresholdError: "Threshold can't be negative.",
    });
    expect(validateTierDraft({ name: "Ambassador", threshold: "2147483648" }, LADDER)).toEqual({
      ok: false,
      nameError: null,
      thresholdError: "Threshold is too high.",
    });
  });

  it("lets a row keep its own values while editing", () => {
    expect(validateTierDraft({ name: "Gold", threshold: "25000" }, LADDER, "t2").ok).toBe(true);
  });
});
