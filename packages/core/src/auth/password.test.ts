import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./password.js";

describe("password hashing", () => {
  it("verifies the correct password", () => {
    const stored = hashPassword("demo1234");
    expect(stored.startsWith("scrypt$")).toBe(true);
    expect(verifyPassword("demo1234", stored)).toBe(true);
  });

  it("rejects a wrong password and a malformed digest", () => {
    const stored = hashPassword("demo1234");
    expect(verifyPassword("demo12345", stored)).toBe(false);
    expect(verifyPassword("demo1234", "plaintext")).toBe(false);
  });

  it("salts every hash (same password, different digest)", () => {
    expect(hashPassword("demo1234")).not.toBe(hashPassword("demo1234"));
  });
});
