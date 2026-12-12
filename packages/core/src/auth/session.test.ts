import { describe, expect, it } from "vitest";

import { signSession, verifySession } from "./session.js";
import type { SessionClaims } from "./session.js";

const secret = "test-secret-at-least-16-chars";
const claims: SessionClaims = {
  accountId: "acc_123",
  role: "GUEST",
  propertyId: null,
  exp: Math.floor(Date.now() / 1000) + 3_600,
};

describe("session tokens", () => {
  it("round-trips claims", () => {
    const token = signSession(claims, secret);
    expect(verifySession(token, secret)).toEqual(claims);
  });

  it("rejects a tampered payload", () => {
    const token = signSession(claims, secret);
    const [payload, sig] = token.split(".");
    const forged = Buffer.from(
      JSON.stringify({ ...claims, role: "GROUP_ADMIN" }),
      "utf8",
    ).toString("base64url");
    expect(verifySession(`${forged}.${sig}`, secret)).toBeNull();
    expect(payload).toBeTruthy();
  });

  it("rejects a signature made with another secret", () => {
    const token = signSession(claims, "another-secret-16-chars");
    expect(verifySession(token, secret)).toBeNull();
  });

  it("rejects expired tokens", () => {
    const expired = { ...claims, exp: Math.floor(Date.now() / 1000) - 1 };
    expect(verifySession(signSession(expired, secret), secret)).toBeNull();
  });

  it("rejects malformed input", () => {
    expect(verifySession("not-a-token", secret)).toBeNull();
    expect(verifySession("", secret)).toBeNull();
  });
});
