import {
  EarnRuleMissingError,
  InsufficientFundsError,
  InsufficientPointsError,
  InvalidStateError,
  NotFoundError,
  SoldOutError,
} from "@resort/core";
import { GraphQLError } from "graphql";

/**
 * Stable, client-readable codes. The web shell switches on these instead of
 * parsing prose, so a copy change never breaks error UX.
 */
export type ApiErrorCode =
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "invalid_state"
  | "sold_out"
  | "insufficient_points"
  | "insufficient_funds"
  | "earn_rule_missing"
  | "pass_invalid"
  | "pass_expired"
  | "perk_invalid"
  | "perk_expired"
  | "persisted_query_required"
  | "persisted_query_not_found";

export function apiError(
  code: ApiErrorCode,
  message: string,
  extra: Record<string, unknown> = {},
): GraphQLError {
  return new GraphQLError(message, { extensions: { code, ...extra } });
}

export function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  if ("code" in error && (error as { code?: unknown }).code === "23505") return true;
  // Drizzle 0.45 wraps driver errors in DrizzleQueryError; the Postgres code
  // lives on the cause.
  if ("cause" in error) return isUniqueViolation((error as { cause?: unknown }).cause);
  return false;
}

/**
 * Postgres `22P02` (invalid text representation) is what a malformed UUID
 * argument produces before any policy check can run. Surfacing it as a domain
 * code keeps the client from receiving a masked 500.
 */
export function isInvalidIdError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  if ("code" in error && (error as { code?: unknown }).code === "22P02") return true;
  if ("cause" in error) return isInvalidIdError((error as { cause?: unknown }).cause);
  return false;
}

/**
 * Domain errors become GraphQLErrors with a machine code. Anything else is
 * re-thrown untouched so Yoga can mask it instead of leaking internals.
 */
export function mapDomainError(error: unknown): never {
  if (error instanceof GraphQLError) throw error;

  if (error instanceof SoldOutError) {
    throw apiError("sold_out", error.message, { remaining: error.remaining });
  }
  if (error instanceof InsufficientPointsError) {
    throw apiError("insufficient_points", error.message, {
      balance: error.balance,
      requested: error.requested,
    });
  }
  if (error instanceof InsufficientFundsError) {
    throw apiError("insufficient_funds", error.message, {
      balance: error.balance,
      requested: error.requested,
    });
  }
  if (error instanceof NotFoundError) {
    throw apiError("not_found", error.message);
  }
  if (error instanceof InvalidStateError) {
    throw apiError("invalid_state", error.message);
  }
  if (error instanceof EarnRuleMissingError) {
    throw apiError("earn_rule_missing", error.message);
  }
  if (error instanceof RangeError) {
    throw apiError("invalid_state", error.message);
  }
  if (isUniqueViolation(error)) {
    throw apiError("invalid_state", "Duplicate write rejected by an idempotency constraint");
  }
  if (isInvalidIdError(error)) {
    throw apiError("invalid_state", "Malformed identifier");
  }

  throw error;
}
