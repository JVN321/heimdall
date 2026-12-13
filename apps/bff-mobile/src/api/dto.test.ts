import { describe, expect, it } from "vitest";

import { toWalletDto } from "./dto.js";

function wallet(tier: string, tierCredits: number) {
  return {
    points: 0,
    tier,
    tierCredits,
    version: 1,
    updatedAt: new Date("2026-01-01T00:00:00Z"),
  };
}

describe("toWalletDto", () => {
  it("previews the seeded ladder for a known tier", () => {
    const dto = toWalletDto(wallet("GOLD", 62_000));

    expect(dto.tier).toBe("GOLD");
    expect(dto.tierProgress.currentThreshold).toBe(25_000);
    expect(dto.tierProgress.nextTier).toBe("PLATINUM");
    expect(dto.tierProgress.nextThreshold).toBe(75_000);
    expect(dto.tierProgress.pointsToNextTier).toBe(13_000);
    expect(dto.tierProgress.progressBps).toBe(7_400);
  });

  it("has no invented next rung for a group-configured tier", () => {
    const dto = toWalletDto(wallet("OBSIDIAN", 120_000));

    expect(dto.tier).toBe("OBSIDIAN");
    expect(dto.tierProgress.tier).toBe("OBSIDIAN");
    expect(dto.tierProgress.currentThreshold).toBe(0);
    expect(dto.tierProgress.nextTier).toBeNull();
    expect(dto.tierProgress.nextThreshold).toBeNull();
    expect(dto.tierProgress.pointsToNextTier).toBeNull();
    expect(dto.tierProgress.progressBps).toBe(0);
  });
});
