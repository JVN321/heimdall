import { describe, expect, it } from "vitest";

import { describeBookingError, GraphQLRequestError } from "./graphql.js";

describe("describeBookingError", () => {
  it("turns an under-funded wallet into a next step", () => {
    const error = new GraphQLRequestError("Not enough stored value", {
      code: "insufficient_funds",
      details: { balance: 1_000, requested: 12_000 },
    });
    expect(describeBookingError(error)).toBe(
      "Not enough stored value for this booking. Top up in Limits, then try again.",
    );
  });

  it("keeps generic booking failures honest", () => {
    const error = new GraphQLRequestError("Venue is sold out", { code: "sold_out" });
    expect(describeBookingError(error)).toBe("Venue is sold out");
  });

  it("handles non-GraphQL failures", () => {
    expect(describeBookingError(new Error("network down"))).toBe("network down");
  });
});
