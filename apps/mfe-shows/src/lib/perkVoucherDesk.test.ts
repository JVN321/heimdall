import { describe, expect, it } from "vitest";

import {
  describePerkVoucherError,
  parsePerkVoucher,
  parseRedeemPerkVoucherResult,
  queryKeys,
} from "./api.js";
import { GraphQLRequestError } from "./graphql.js";

const voucher = {
  id: "red_dining_1",
  perkId: "perk_dining",
  perkName: "Dining Credit",
  description: "₹2,000 dining credit",
  category: "DINING",
  pointCost: 12_000,
  propertyId: null,
  propertyName: null,
  memberName: "Ananya Rao",
  token: "hp1:red_dining_1:1893456000:0123456789abcdef",
  expiresAt: "2026-12-20T09:00:00.000Z",
  status: "ISSUED",
  redeemedAt: null,
};

describe("parsePerkVoucher", () => {
  it("keeps every field the desk and the wallet render", () => {
    expect(parsePerkVoucher(voucher)).toEqual({
      id: "red_dining_1",
      perkId: "perk_dining",
      perkName: "Dining Credit",
      description: "₹2,000 dining credit",
      category: "DINING",
      pointCost: 12_000,
      propertyId: null,
      propertyName: null,
      memberName: "Ananya Rao",
      token: "hp1:red_dining_1:1893456000:0123456789abcdef",
      expiresAt: "2026-12-20T09:00:00.000Z",
      status: "ISSUED",
      redeemedAt: null,
    });
  });

  it("normalises a redeemed, property-scoped voucher", () => {
    const parsed = parsePerkVoucher({
      ...voucher,
      propertyId: "prop_1",
      propertyName: "Marina Bay",
      status: "REDEEMED",
      redeemedAt: "2026-12-13T10:15:00.000Z",
    });
    expect(parsed.propertyName).toBe("Marina Bay");
    expect(parsed.status).toBe("REDEEMED");
    expect(parsed.redeemedAt).toBe("2026-12-13T10:15:00.000Z");
  });

  it("degrades unknown text fields instead of inventing values", () => {
    const parsed = parsePerkVoucher({ id: "red_2", category: "MYSTERY", status: "PENDING" });
    expect(parsed.perkName).toBe("");
    expect(parsed.memberName).toBe("");
    expect(parsed.token).toBe("");
    expect(parsed.expiresAt).toBe("");
    expect(parsed.category).toBe("COMP");
    expect(parsed.status).toBe("ISSUED");
    expect(parsed.pointCost).toBe(0);
  });

  it("rejects a row without a redemption id", () => {
    expect(() => parsePerkVoucher({ perkName: "Dining Credit" })).toThrow(GraphQLRequestError);
    expect(() => parsePerkVoucher({ id: "   " })).toThrow(GraphQLRequestError);
    expect(() => parsePerkVoucher(null)).toThrow(GraphQLRequestError);
  });
});

describe("parseRedeemPerkVoucherResult", () => {
  it("maps the voucher and the replay flag", () => {
    const result = parseRedeemPerkVoucherResult({ voucher, alreadyRedeemed: true });
    expect(result.voucher.id).toBe("red_dining_1");
    expect(result.alreadyRedeemed).toBe(true);
  });

  it("treats a missing replay flag as a first redemption", () => {
    expect(parseRedeemPerkVoucherResult({ voucher }).alreadyRedeemed).toBe(false);
  });

  it("rejects a payload without a voucher", () => {
    expect(() => parseRedeemPerkVoucherResult({ alreadyRedeemed: true })).toThrow(
      GraphQLRequestError,
    );
    expect(() => parseRedeemPerkVoucherResult(null)).toThrow(GraphQLRequestError);
  });
});

describe("describePerkVoucherError", () => {
  const copyFor = (code: string) =>
    describePerkVoucherError(new GraphQLRequestError("server said no", { code }));

  it("sends an expired voucher back to Wallet", () => {
    expect(copyFor("perk_expired")).toEqual({
      title: "Voucher expired",
      detail: "Voucher expired — ask the guest to redeem again in Wallet.",
    });
  });

  it("reports an invalid or tampered voucher without a retry prompt", () => {
    expect(copyFor("perk_invalid")).toEqual({
      title: "Voucher rejected",
      detail: "That voucher is not valid.",
    });
  });

  it("names the property scope mismatch", () => {
    expect(copyFor("forbidden")).toEqual({
      title: "Wrong property",
      detail: "This voucher belongs to another property.",
    });
  });

  it("maps an expired session to sign-in copy", () => {
    expect(copyFor("unauthorized")).toEqual({
      title: "Session expired",
      detail: "Sign in again through the resort shell, then scan the voucher.",
    });
  });

  it("falls back to the transport message for anything else", () => {
    expect(
      describePerkVoucherError(new GraphQLRequestError("Voucher service unavailable")),
    ).toEqual({ title: "Voucher check failed", detail: "Voucher service unavailable" });
    expect(describePerkVoucherError(new Error("offline"))).toEqual({
      title: "Voucher check failed",
      detail: "offline",
    });
  });
});

describe("perk voucher cache key", () => {
  it("roots the guest Passes list and the desk under one key", () => {
    expect(queryKeys.perkVouchersRoot).toEqual(["perkvouchers"]);
  });
});
