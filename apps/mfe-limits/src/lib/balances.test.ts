import { describe, expect, it } from "vitest";

import { balancesQueryKey, parseBalances } from "./balances.js";

const wallet = {
  points: 12_400,
  cashBalanceCents: 75_050,
  tier: "PLATINUM",
  tierCredits: 9_000,
};

describe("parseBalances", () => {
  it("reads both balances off the wallet row", () => {
    expect(parseBalances(wallet)).toEqual(wallet);
  });

  it("accepts a zero cash balance without treating it as missing", () => {
    expect(parseBalances({ ...wallet, cashBalanceCents: 0 }).cashBalanceCents).toBe(0);
  });

  it("rejects a payload it cannot render instead of printing undefined", () => {
    expect(() => parseBalances({ ...wallet, points: "12400" })).toThrow();
    expect(() => parseBalances({ ...wallet, cashBalanceCents: 12.5 })).toThrow();
    expect(() => parseBalances({ ...wallet, tier: "" })).toThrow();
    expect(() => parseBalances(null)).toThrow();
  });

  it("stays under the wallet root so the SSE sweep refreshes it", () => {
    expect(balancesQueryKey[0]).toBe("wallet");
    expect(balancesQueryKey).not.toEqual(["wallet"]);
  });
});
