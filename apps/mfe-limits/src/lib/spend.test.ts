import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import { balancesQueryKey } from "./balances.js";
import { GraphQLRequestError } from "./graphql.js";
import {
  QUICK_SPEND_CENTS,
  insufficientFundsText,
  quickSpendOptions,
  refreshAfterSpend,
  spendErrorText,
} from "./spend.js";

function insufficient(details: Record<string, unknown>, message: string) {
  return new GraphQLRequestError(message, { code: "insufficient_funds", details });
}

describe("quickSpendOptions", () => {
  it("labels the quick ladder from the cents so copy cannot drift", () => {
    const options = quickSpendOptions(null);
    expect(options.map((option) => option.cents)).toEqual([...QUICK_SPEND_CENTS]);
    expect(options.map((option) => option.label)).toEqual(["₹100", "₹250", "₹500"]);
    expect(options.every((option) => option.affordable)).toBe(true);
    expect(options.every((option) => option.blockedReason === null)).toBe(true);
  });

  it("disables only amounts above the cash balance and gives the reason", () => {
    const options = quickSpendOptions(25_000);
    expect(options.map((option) => option.affordable)).toEqual([true, true, false]);
    expect(options[2]?.blockedReason).toBe("Not enough cash balance for ₹500. Top up first.");
  });

  it("keeps an amount equal to the cash balance spendable", () => {
    const options = quickSpendOptions(10_000);
    expect(options.map((option) => option.affordable)).toEqual([true, false, false]);
  });

  it("blocks every amount against an empty wallet", () => {
    const options = quickSpendOptions(0);
    expect(options.some((option) => option.affordable)).toBe(false);
  });
});

describe("insufficient funds copy", () => {
  it("names the requested amount from the error extensions", () => {
    expect(
      spendErrorText(
        insufficient(
          { balance: 400_000, requested: 50_000 },
          "Cash balance ₹4,000.00 cannot cover ₹5,000.00.",
        ),
      ),
    ).toBe("Not enough cash balance for ₹500. Top up first.");
  });

  it("falls back to the balance when only that extension is present", () => {
    expect(spendErrorText(insufficient({ balance: 400_000 }, "Rejected."))).toBe(
      "Not enough cash balance. ₹4,000 available. Top up first.",
    );
  });

  it("passes the server message through when extensions carry no amounts", () => {
    const message = "Cash balance ₹4,000.00 is below the ₹5,000.00 requested.";
    expect(spendErrorText(insufficient({}, message))).toBe(message);
  });

  it("never renders an empty notice", () => {
    expect(insufficientFundsText(null, null, "   ")).toBe(
      "Not enough cash balance. Top up first.",
    );
  });

  it("keeps other failures generic instead of claiming a shortfall", () => {
    const locked = new GraphQLRequestError("The account is locked.", {
      code: "invalid_state",
    });
    expect(spendErrorText(locked)).toBe("Could not record spend. The account is locked.");
    expect(spendErrorText(new Error("Network down."))).toBe(
      "Could not record spend. Network down.",
    );
  });
});

describe("refreshAfterSpend", () => {
  it("invalidates the limits read and the wallet balances together", async () => {
    const queryClient = new QueryClient();
    const limitsKey = ["limits", "acc_1"] as const;
    queryClient.setQueryData(limitsKey, { spentTodayCents: 0 });
    queryClient.setQueryData(balancesQueryKey, { cashBalanceCents: 500_000 });

    await refreshAfterSpend(queryClient, limitsKey);

    expect(queryClient.getQueryState(limitsKey)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(balancesQueryKey)?.isInvalidated).toBe(true);
  });
});
