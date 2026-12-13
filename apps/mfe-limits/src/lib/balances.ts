import { GraphQLRequestError, graphqlRequest, isRecord } from "./graphql.js";

/**
 * The two balances a guest actually holds: loyalty points (spendable on perks)
 * and stored-value cash (spendable on top-ups). Both live on the same wallet
 * row in Postgres, so one query reads them and they can never disagree on
 * screen the way two independent counters would.
 */
export type Balances = {
  points: number;
  cashBalanceCents: number;
  tier: string;
  tierCredits: number;
};

/**
 * The `wallet` root segment is deliberate: the shell's SSE sweep invalidates by
 * root, and every `wallet.*` event already refreshes the wallet page. Keying
 * the limits copy under `["wallet", "balances"]` keeps it live without colliding
 * with the loyalty remote's own `["wallet"]` entry.
 */
export const balancesQueryKey = ["wallet", "balances"] as const;

const BALANCES_QUERY = `query WalletBalances {
  wallet { points cashBalanceCents tier tierCredits }
}`;

function invalidPayload(): GraphQLRequestError {
  return new GraphQLRequestError("The server returned an unexpected wallet payload.", {
    code: "invalid_payload",
  });
}

function readInt(record: Record<string, unknown>, field: string): number {
  const value = record[field];
  if (typeof value === "number" && Number.isInteger(value)) return value;
  throw invalidPayload();
}

export function parseBalances(value: unknown): Balances {
  if (!isRecord(value)) throw invalidPayload();
  const tier = value["tier"];
  if (typeof tier !== "string" || tier.length === 0) throw invalidPayload();
  return {
    points: readInt(value, "points"),
    cashBalanceCents: readInt(value, "cashBalanceCents"),
    tier,
    tierCredits: readInt(value, "tierCredits"),
  };
}

/** Reads the signed-in member's wallet; the BFF rejects anonymous callers. */
export async function fetchBalances(signal?: AbortSignal): Promise<Balances> {
  const data = await graphqlRequest(BALANCES_QUERY, undefined, { signal });
  return parseBalances(data["wallet"]);
}
