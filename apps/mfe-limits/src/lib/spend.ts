import type { QueryClient } from "@tanstack/react-query";

import { balancesQueryKey } from "./balances.js";
import { formatCentsCompact } from "./format.js";
import { describeError, GraphQLRequestError } from "./graphql.js";

/** Quick amounts on the simulator, in paise. Labels derive from the cents. */
export const QUICK_SPEND_CENTS = [10_000, 25_000, 50_000] as const;

export type QuickSpendOption = {
  cents: number;
  label: string;
  affordable: boolean;
  /** Why the button is disabled, or null when it can be pressed. */
  blockedReason: string | null;
};

/**
 * `simulateSpend` debits the wallet in the same transaction as the cap write, so
 * an amount above the cash balance can never succeed. Disabling it locally beats
 * a round-trip to the same answer; a null balance (query still in flight) keeps
 * every amount available and lets the server decide.
 */
export function quickSpendOptions(cashBalanceCents: number | null): QuickSpendOption[] {
  return QUICK_SPEND_CENTS.map((cents) => {
    const label = formatCentsCompact(cents);
    const affordable = cashBalanceCents === null || cents <= cashBalanceCents;
    return {
      cents,
      label,
      affordable,
      blockedReason: affordable ? null : `Not enough cash balance for ${label}. Top up first.`,
    };
  });
}

function readCents(details: Record<string, unknown>, field: string): number | null {
  const value = details[field];
  return typeof value === "number" && Number.isInteger(value) ? value : null;
}

/**
 * `insufficient_funds` is an outcome, not a transport failure: the server
 * refused before writing anything, and the error extensions carry the numbers
 * the guest needs. The server message already names the balance, so it is the
 * fallback when a proxy strips the extensions.
 */
export function insufficientFundsText(
  requestedCents: number | null,
  balanceCents: number | null,
  serverMessage: string,
): string {
  if (requestedCents !== null) {
    return `Not enough cash balance for ${formatCentsCompact(requestedCents)}. Top up first.`;
  }
  if (balanceCents !== null) {
    return `Not enough cash balance. ${formatCentsCompact(balanceCents)} available. Top up first.`;
  }
  const message = serverMessage.trim();
  return message.length > 0 ? message : "Not enough cash balance. Top up first.";
}

/** Error copy for a rejected spend; a shortfall never collapses into a generic line. */
export function spendErrorText(error: unknown): string {
  if (error instanceof GraphQLRequestError && error.code === "insufficient_funds") {
    return insufficientFundsText(
      readCents(error.details, "requested"),
      readCents(error.details, "balance"),
      error.message,
    );
  }
  return `Could not record spend. ${describeError(error)}`;
}

/**
 * A recorded spend moves two server reads: today's cap and the wallet cash
 * balance. Refetch both from the server instead of subtracting locally from the
 * balances card, which could drift from the ledger.
 */
export async function refreshAfterSpend(
  queryClient: QueryClient,
  limitsKey: readonly unknown[],
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: limitsKey }),
    queryClient.invalidateQueries({ queryKey: balancesQueryKey }),
  ]);
}
