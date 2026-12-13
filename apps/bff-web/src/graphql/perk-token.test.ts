import { describe, expect, it } from "vitest";

import { issuePerkToken, parsePerkToken, verifyPerkToken } from "./perk-token.js";

const DAY_MS = 24 * 60 * 60 * 1000;

const claims = {
  redemptionId: "6f1d3a2e-7a1c-4f4e-9a5b-8f0f1d2c3b4a",
  accountId: "1b2c3d4e-5f60-4a7b-8c9d-0e1f2a3b4c5d",
  perkId: "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d",
};

const expiresAt = new Date("2026-12-20T10:00:00.000Z");
const beforeExpiry = new Date("2026-12-15T10:00:00.000Z");

describe("perk voucher token", () => {
  it("round-trips a signed hp1 payload", () => {
    const token = issuePerkToken(claims, expiresAt);
    expect(token.startsWith("hp1:")).toBe(true);

    const parsed = parsePerkToken(token);
    expect(parsed).toEqual({
      redemptionId: claims.redemptionId,
      expEpoch: Math.floor(expiresAt.getTime() / 1000),
    });

    expect(verifyPerkToken(token, claims, expiresAt, beforeExpiry)).toEqual({
      ok: true,
      expiresAt: new Date(Math.floor(expiresAt.getTime() / 1000) * 1000),
    });
  });

  it("binds the token to its voucher, member and perk", () => {
    const token = issuePerkToken(claims, expiresAt);

    expect(
      verifyPerkToken(token, { ...claims, accountId: claims.perkId }, expiresAt),
    ).toMatchObject({ ok: false, reason: "invalid" });
    expect(
      verifyPerkToken(token, { ...claims, perkId: claims.accountId }, expiresAt),
    ).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("rejects a tampered MAC, redemption id or expiry", () => {
    const token = issuePerkToken(claims, expiresAt);
    const [version, redemptionId, exp, mac] = token.split(":");
    if (!version || !redemptionId || !exp || !mac) throw new Error("token shape changed");

    const flipped = mac.endsWith("a") ? `${mac.slice(0, -1)}b` : `${mac.slice(0, -1)}a`;
    expect(
      verifyPerkToken(`${version}:${redemptionId}:${exp}:${flipped}`, claims, expiresAt),
    ).toMatchObject({ ok: false, reason: "invalid" });

    const otherId = "00000000-0000-4000-8000-000000000000";
    expect(verifyPerkToken(`${version}:${otherId}:${exp}:${mac}`, claims, expiresAt)).toMatchObject(
      {
        ok: false,
        reason: "invalid",
      },
    );

    // A pushed-forward expiry cannot keep a used voucher alive: the row's
    // stored expiry is part of the claim the MAC must match.
    const extended = String(Number(exp) + 30 * 24 * 60 * 60);
    expect(
      verifyPerkToken(`${version}:${redemptionId}:${extended}:${mac}`, claims, expiresAt),
    ).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("reports an expired token", () => {
    const expiredAt = new Date("2026-12-01T10:00:00.000Z");
    const token = issuePerkToken(claims, expiredAt);

    expect(
      verifyPerkToken(token, claims, expiredAt, new Date(expiredAt.getTime() + DAY_MS)),
    ).toEqual({
      ok: false,
      reason: "expired",
    });
  });

  it("treats malformed payloads as unparseable", () => {
    for (const token of [
      "",
      "hp1",
      "hp1:only-three:123",
      "hd1:6f1d3a2e-7a1c-4f4e-9a5b-8f0f1d2c3b4a:1900000000:deadbeef",
      "hp1::1900000000:deadbeef",
      "hp1:6f1d3a2e-7a1c-4f4e-9a5b-8f0f1d2c3b4a:not-a-number:deadbeef",
      "hp1:6f1d3a2e-7a1c-4f4e-9a5b-8f0f1d2c3b4a:-1:deadbeef",
    ]) {
      expect(parsePerkToken(token)).toBeNull();
    }

    expect(verifyPerkToken("", claims, expiresAt)).toMatchObject({
      ok: false,
      reason: "malformed",
    });
    expect(verifyPerkToken("hp1:a:b:c:d", claims, expiresAt)).toMatchObject({
      ok: false,
      reason: "malformed",
    });
  });
});
