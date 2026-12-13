import { describe, expect, it } from "vitest";

import { GraphQLRequestError } from "./graphql.js";
import {
  parsePerkVoucher,
  parsePerkVouchers,
  perkVoucherQueryKey,
  perkVoucherState,
  perkVoucherView,
  type PerkVoucher,
} from "./perkVouchers.js";

const NOW = new Date("2026-12-13T12:00:00.000Z").getTime();
const LATER = "2026-12-20T12:00:00.000Z";
const EARLIER = "2026-12-13T11:59:59.000Z";

const row = {
  id: "rdm_2f1c9a4e",
  perkId: "perk_dining",
  perkName: "Dining Credit",
  description: "₹2,000 to spend at any resort restaurant",
  category: "DINING",
  pointCost: 1_500,
  propertyId: "prop_marina",
  propertyName: "Marina Bay Resort",
  memberName: "Ananya Rao",
  token: "hp1:rdm_2f1c9a4e:1797156000:8f3a1c9d4b2e7f01",
  expiresAt: LATER,
  status: "ISSUED",
  redeemedAt: null,
};

const voucher = (overrides: Partial<PerkVoucher> = {}): PerkVoucher => ({
  id: "rdm_2f1c9a4e",
  perkId: "perk_dining",
  perkName: "Dining Credit",
  description: "₹2,000 to spend at any resort restaurant",
  category: "DINING",
  pointCost: 1_500,
  propertyId: "prop_marina",
  propertyName: "Marina Bay Resort",
  memberName: "Ananya Rao",
  token: "hp1:rdm_2f1c9a4e:1797156000:8f3a1c9d4b2e7f01",
  expiresAt: LATER,
  status: "ISSUED",
  redeemedAt: null,
  ...overrides,
});

describe("perk voucher query key", () => {
  it("is the root key the loyalty remote invalidates after a redeem", () => {
    expect(perkVoucherQueryKey).toEqual(["perkvouchers"]);
  });
});

describe("parsePerkVoucher", () => {
  it("keeps every field the passes list and dialog render", () => {
    expect(parsePerkVoucher(row)).toEqual(voucher());
  });

  it("normalises a group-wide voucher with no property", () => {
    const parsed = parsePerkVoucher({ ...row, propertyId: null, propertyName: null });

    expect(parsed.propertyId).toBeNull();
    expect(parsed.propertyName).toBeNull();
  });

  it("defaults an absent description and member name instead of rendering undefined", () => {
    const parsed = parsePerkVoucher({ ...row, description: undefined, memberName: "  " });

    expect(parsed.description).toBe("");
    expect(parsed.memberName).toBe("");
  });

  it("trims the token and the perk name", () => {
    const parsed = parsePerkVoucher({ ...row, token: `  ${row.token}  `, perkName: " Credit " });

    expect(parsed.token).toBe(row.token);
    expect(parsed.perkName).toBe("Credit");
  });

  it("rejects a row without an id, perk or token", () => {
    expect(() => parsePerkVoucher({ ...row, id: undefined })).toThrow(GraphQLRequestError);
    expect(() => parsePerkVoucher({ ...row, perkId: "  " })).toThrow(GraphQLRequestError);
    expect(() => parsePerkVoucher({ ...row, token: "" })).toThrow(GraphQLRequestError);
  });

  it("rejects a broken expiry, cost or status", () => {
    expect(() => parsePerkVoucher({ ...row, expiresAt: "soon" })).toThrow(GraphQLRequestError);
    expect(() => parsePerkVoucher({ ...row, pointCost: -1 })).toThrow(GraphQLRequestError);
    expect(() => parsePerkVoucher({ ...row, pointCost: "1500" })).toThrow(GraphQLRequestError);
    expect(() => parsePerkVoucher({ ...row, status: "VOID" })).toThrow(GraphQLRequestError);
    expect(() => parsePerkVoucher({ ...row, category: "CASINO" })).toThrow(GraphQLRequestError);
  });

  it("matches the malformed-response code the UI branches on", () => {
    try {
      parsePerkVoucher({ ...row, status: "VOID" });
      expect.unreachable("a VOID status must not parse");
    } catch (error) {
      expect(error).toBeInstanceOf(GraphQLRequestError);
      expect((error as GraphQLRequestError).code).toBe("malformed_response");
    }
  });
});

describe("parsePerkVouchers", () => {
  it("accepts an empty list: a member may hold no vouchers", () => {
    expect(parsePerkVouchers([])).toEqual([]);
  });

  it("maps every row in server order", () => {
    const rows = parsePerkVouchers([row, { ...row, id: "rdm_9", perkName: "Spa Credit" }]);

    expect(rows.map((entry) => entry.id)).toEqual(["rdm_2f1c9a4e", "rdm_9"]);
    expect(rows[1]?.perkName).toBe("Spa Credit");
  });

  it("rejects a payload that is not a list", () => {
    expect(() => parsePerkVouchers(null)).toThrow(GraphQLRequestError);
    expect(() => parsePerkVouchers(undefined)).toThrow(GraphQLRequestError);
    expect(() => parsePerkVouchers({ perkVouchers: [] })).toThrow(GraphQLRequestError);
  });

  it("rejects the whole list when one row is malformed", () => {
    expect(() => parsePerkVouchers([row, { id: "rdm_broken" }])).toThrow(GraphQLRequestError);
  });
});

describe("perkVoucherState", () => {
  it("is valid while the signed token is inside its TTL", () => {
    expect(perkVoucherState(voucher(), NOW)).toBe("valid");
  });

  it("is expired at or after the expiry", () => {
    expect(perkVoucherState(voucher({ expiresAt: EARLIER }), NOW)).toBe("expired");
    expect(perkVoucherState(voucher({ expiresAt: "2026-12-13T12:00:00.000Z" }), NOW)).toBe(
      "expired",
    );
  });

  it("is used once staff redeemed it, even before the token expires", () => {
    expect(
      perkVoucherState(
        voucher({ status: "REDEEMED", redeemedAt: "2026-12-13T11:00:00.000Z" }),
        NOW,
      ),
    ).toBe("used");
  });

  it("stays used after the token expiry too", () => {
    expect(perkVoucherState(voucher({ status: "REDEEMED", expiresAt: EARLIER }), NOW)).toBe("used");
  });
});

describe("perkVoucherView", () => {
  it("carries the token, expiry and redemption into the pass dialog model", () => {
    const view = perkVoucherView(voucher({ status: "REDEEMED", redeemedAt: LATER }));

    expect(view).toEqual({
      reservationId: "rdm_2f1c9a4e",
      title: "Dining Credit",
      createdAt: LATER,
      token: "hp1:rdm_2f1c9a4e:1797156000:8f3a1c9d4b2e7f01",
      expiresAt: LATER,
      usedAt: LATER,
    });
  });

  it("leaves usedAt null while the voucher is still live", () => {
    expect(perkVoucherView(voucher()).usedAt).toBeNull();
  });
});
