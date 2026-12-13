import { describe, expect, it } from "vitest";

import {
  normalizeMemberLockSearch,
  parseMemberLock,
  parseMemberLocks,
  queryKeys,
} from "./api.js";
import { GraphQLRequestError } from "./graphql.js";

const row = {
  accountId: "acc_1",
  displayName: "Ananya Rao",
  email: "ananya@demo.resort",
  propertyId: "prop_1",
  propertyName: "Marina Bay",
  locked: true,
  lockedAt: "2026-12-13T09:41:00.000Z",
  spentTodayCents: 500_000,
  dailyCapCents: 400_000,
};

describe("parseMemberLock", () => {
  it("keeps every field the staff desk renders", () => {
    expect(parseMemberLock(row)).toEqual({
      accountId: "acc_1",
      displayName: "Ananya Rao",
      email: "ananya@demo.resort",
      propertyId: "prop_1",
      propertyName: "Marina Bay",
      locked: true,
      lockedAt: "2026-12-13T09:41:00.000Z",
      spentTodayCents: 500_000,
      dailyCapCents: 400_000,
    });
  });

  it("normalises null property, cap and lock time instead of trusting the generic", () => {
    const parsed = parseMemberLock({
      accountId: "acc_2",
      displayName: "Rahul",
      email: "rahul@demo.resort",
      propertyId: null,
      propertyName: null,
      locked: true,
      lockedAt: null,
      spentTodayCents: 0,
      dailyCapCents: null,
    });

    expect(parsed.propertyId).toBeNull();
    expect(parsed.propertyName).toBeNull();
    expect(parsed.lockedAt).toBeNull();
    expect(parsed.dailyCapCents).toBeNull();
    expect(parsed.spentTodayCents).toBe(0);
  });

  it("falls back to the email, then the account id, when a display name is missing", () => {
    expect(parseMemberLock({ accountId: "acc_3", email: "a@b.c" }).displayName).toBe("a@b.c");
    expect(parseMemberLock({ accountId: "acc_4" }).displayName).toBe("acc_4");
  });

  it("defaults spend to zero and the lock flag to false when the server omits them", () => {
    const parsed = parseMemberLock({ accountId: "acc_5" });
    expect(parsed.spentTodayCents).toBe(0);
    expect(parsed.locked).toBe(false);
    expect(parsed.email).toBe("");
  });

  it("rejects a row without an account id", () => {
    expect(() => parseMemberLock({ displayName: "No id" })).toThrow(GraphQLRequestError);
    expect(() => parseMemberLock({ accountId: "   " })).toThrow(GraphQLRequestError);
  });
});

describe("parseMemberLocks", () => {
  it("maps every row", () => {
    const rows = parseMemberLocks([row, { ...row, accountId: "acc_9" }]);
    expect(rows.map((entry) => entry.accountId)).toEqual(["acc_1", "acc_9"]);
  });

  it("rejects a payload that is not a list", () => {
    expect(() => parseMemberLocks(null)).toThrow(GraphQLRequestError);
    expect(() => parseMemberLocks({ accounts: [] })).toThrow(GraphQLRequestError);
  });
});

describe("member lock search", () => {
  it("trims and treats a blank box as no filter", () => {
    expect(normalizeMemberLockSearch("  ananya ")).toBe("ananya");
    expect(normalizeMemberLockSearch("")).toBeNull();
    expect(normalizeMemberLockSearch("   ")).toBeNull();
  });

  it("shares one cache entry for every empty search", () => {
    expect(queryKeys.memberLocks("")).toEqual(queryKeys.memberLocks("   "));
    expect(queryKeys.memberLocks("")).toEqual(["staff", "memberLocks", "all"]);
  });

  it("keeps distinct searches apart and roots the list under the staff locks key", () => {
    expect(queryKeys.memberLocks("ananya")).not.toEqual(queryKeys.memberLocks("rahul"));
    expect(queryKeys.memberLocksRoot).toEqual(["staff", "memberLocks"]);
    expect(queryKeys.memberLocks("ananya")[0]).toBe(queryKeys.memberLocksRoot[0]);
  });
});
