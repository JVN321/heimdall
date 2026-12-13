import { describe, expect, it } from "vitest";

import { PASS_PREFIX, PERK_PREFIX, parsePassPayload, parsePerkPayload } from "./qr.js";

const MAC = "0123456789abcdef0123456789abcdef";
const voucherId = "red_dining_1";
const perkToken = `${PERK_PREFIX}:${voucherId}:1893456000:${MAC}`;
const passToken = `${PASS_PREFIX}:res_1234:1893456000:${MAC}`;

describe("parsePerkPayload", () => {
  it("returns the voucher id and the full signed token", () => {
    expect(parsePerkPayload(perkToken)).toEqual({ voucherId, token: perkToken });
  });

  it("trims surrounding whitespace but keeps the payload verbatim", () => {
    expect(parsePerkPayload(`  ${perkToken}\n`)).toEqual({ voucherId, token: perkToken });
  });

  it("accepts an uppercase MAC", () => {
    const upper = `${PERK_PREFIX}:${voucherId}:1893456000:${MAC.toUpperCase()}`;
    expect(parsePerkPayload(upper)?.token).toBe(upper);
  });

  it("rejects a token that is missing the MAC or has extra segments", () => {
    expect(parsePerkPayload(`${PERK_PREFIX}:${voucherId}:1893456000`)).toBeNull();
    expect(parsePerkPayload(`${perkToken}:extra`)).toBeNull();
  });

  it("rejects an empty id, expiry or MAC", () => {
    expect(parsePerkPayload(`${PERK_PREFIX}::1893456000:${MAC}`)).toBeNull();
    expect(parsePerkPayload(`${PERK_PREFIX}:${voucherId}::${MAC}`)).toBeNull();
    expect(parsePerkPayload(`${PERK_PREFIX}:${voucherId}:1893456000:`)).toBeNull();
  });

  it("rejects a non-numeric expiry", () => {
    expect(parsePerkPayload(`${PERK_PREFIX}:${voucherId}:soon:${MAC}`)).toBeNull();
  });

  it("rejects a MAC that is too short or not hexadecimal", () => {
    expect(parsePerkPayload(`${PERK_PREFIX}:${voucherId}:1893456000:0123456789abcde`)).toBeNull();
    expect(parsePerkPayload(`${PERK_PREFIX}:${voucherId}:1893456000:zzzzzzzzzzzzzzzz`)).toBeNull();
  });

  it("returns null for a pass, a bare id or an empty scan", () => {
    expect(parsePerkPayload(passToken)).toBeNull();
    expect(parsePerkPayload("res_1234")).toBeNull();
    expect(parsePerkPayload("")).toBeNull();
    expect(parsePerkPayload("   ")).toBeNull();
    expect(parsePerkPayload(`HP1:${voucherId}:1893456000:${MAC}`)).toBeNull();
  });

  it("never parses a perk token as a pass payload", () => {
    expect(parsePassPayload(perkToken)).toBeNull();
  });
});

describe("parsePassPayload", () => {
  it("still returns a signed pass verbatim", () => {
    expect(parsePassPayload(passToken)).toEqual({
      reservationId: "res_1234",
      passToken,
    });
  });

  it("still unwraps a ?pass= URL", () => {
    const url = `https://resort.test/bookings?pass=${encodeURIComponent(passToken)}`;
    expect(parsePassPayload(url)).toEqual({ reservationId: "res_1234", passToken });
  });

  it("still reads a reservation id from a URL", () => {
    expect(parsePassPayload("https://resort.test/bookings?r=res_5678")).toEqual({
      reservationId: "res_5678",
      passToken: null,
    });
  });

  it("still accepts a bare reservation id", () => {
    expect(parsePassPayload("  res_9012  ")).toEqual({
      reservationId: "res_9012",
      passToken: null,
    });
  });

  it("still rejects a malformed signed pass", () => {
    expect(parsePassPayload(`${PASS_PREFIX}:res_1234:1893456000`)).toBeNull();
    expect(parsePassPayload(`${PASS_PREFIX}:res_1234:soon:${MAC}`)).toBeNull();
  });
});
