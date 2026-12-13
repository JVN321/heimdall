import { describe, expect, it } from "vitest";

import { formatCents, formatCentsCompact, formatTier } from "./format.js";

describe("formatCentsCompact", () => {
  it("drops the paise from whole rupees", () => {
    expect(formatCentsCompact(10_000)).toBe("₹100");
    expect(formatCentsCompact(50_000)).toBe("₹500");
    expect(formatCentsCompact(500_000)).toBe("₹5,000");
  });

  it("keeps both paise digits for a fractional amount", () => {
    expect(formatCentsCompact(1_250)).toBe("₹12.50");
  });

  it("stays distinct from the exact money format", () => {
    expect(formatCents(50_000)).toBe("₹500.00");
  });
});

describe("formatTier", () => {
  it("turns the stored tier into a label", () => {
    expect(formatTier("PLATINUM")).toBe("Platinum");
  });
});
