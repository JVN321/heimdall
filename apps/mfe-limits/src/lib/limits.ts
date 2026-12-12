import {
  GraphQLRequestError,
  graphqlRequest,
  isRecord,
  type GraphQLRequestOptions,
} from "./graphql.js";

/** Mirrors the `PlayLimits` object in the web BFF schema. */
export type PlayLimits = {
  dailyCapCents: number | null;
  spentTodayCents: number;
  sessionLimitMinutes: number | null;
  locked: boolean;
};

export type LimitsInput = {
  dailyCapCents: number | null;
  sessionLimitMinutes: number | null;
};

/**
 * Root key for the shared QueryClient. The account id is part of the key so a
 * demo sign-out/sign-in cannot paint one member's spend under another member's
 * name; the SSE bridge can invalidate the whole `["limits"]` prefix.
 */
export function limitsQueryKey(accountId?: string) {
  return ["limits", accountId ?? "self"] as const;
}

const LIMITS_SELECTION = "dailyCapCents spentTodayCents sessionLimitMinutes locked";

const LIMITS_QUERY = `query Limits {
  limits { ${LIMITS_SELECTION} }
}`;

const SET_LIMITS_MUTATION = `mutation SetLimits($dailyCapCents: Int, $sessionLimitMinutes: Int) {
  setLimits(dailyCapCents: $dailyCapCents, sessionLimitMinutes: $sessionLimitMinutes) {
    ${LIMITS_SELECTION}
  }
}`;

const SIMULATE_SPEND_MUTATION = `mutation SimulateSpend($amountCents: Int!) {
  simulateSpend(amountCents: $amountCents) { ${LIMITS_SELECTION} }
}`;

const TOP_UP_MUTATION = `mutation TopUp($amountCents: Int!) {
  topUp(amountCents: $amountCents) { cashBalanceCents amountCents }
}`;

export type TopUpResult = { cashBalanceCents: number; amountCents: number };

function invalidPayload(): GraphQLRequestError {
  return new GraphQLRequestError("The server returned an unexpected play-limits payload.", {
    code: "invalid_payload",
  });
}

function readNullableInt(record: Record<string, unknown>, field: string): number | null {
  const value = record[field];
  if (value === null) return null;
  if (typeof value === "number" && Number.isInteger(value)) return value;
  throw invalidPayload();
}

function readInt(record: Record<string, unknown>, field: string): number {
  const value = readNullableInt(record, field);
  if (value === null) throw invalidPayload();
  return value;
}

export function parseLimits(value: unknown): PlayLimits {
  if (!isRecord(value)) throw invalidPayload();
  const locked = value["locked"];
  if (typeof locked !== "boolean") throw invalidPayload();
  return {
    dailyCapCents: readNullableInt(value, "dailyCapCents"),
    spentTodayCents: readInt(value, "spentTodayCents"),
    sessionLimitMinutes: readNullableInt(value, "sessionLimitMinutes"),
    locked,
  };
}

export async function fetchLimits(signal?: AbortSignal): Promise<PlayLimits> {
  const data = await graphqlRequest(LIMITS_QUERY, undefined, { signal });
  return parseLimits(data["limits"]);
}

/**
 * Saves the group-wide limit. `null` is meaningful: it clears that limit, which
 * is why the variables always include both fields instead of omitting them.
 */
export async function saveLimits(input: LimitsInput, idempotencyKey: string): Promise<PlayLimits> {
  const data = await graphqlRequest(
    SET_LIMITS_MUTATION,
    {
      dailyCapCents: input.dailyCapCents,
      sessionLimitMinutes: input.sessionLimitMinutes,
    } satisfies Record<string, unknown>,
    { idempotencyKey } satisfies GraphQLRequestOptions,
  );
  return parseLimits(data["setLimits"]);
}

/** Demo-only server write: records spend and lets the server set `locked`. */
export async function topUp(
  amountCents: number,
  idempotencyKey: string,
): Promise<TopUpResult> {
  const data = await graphqlRequest(TOP_UP_MUTATION, { amountCents }, { idempotencyKey });
  const result = data["topUp"];
  if (!isRecord(result)) throw invalidPayload();
  return {
    cashBalanceCents: readInt(result, "cashBalanceCents"),
    amountCents: readInt(result, "amountCents"),
  };
}

export async function simulateSpend(
  amountCents: number,
  idempotencyKey: string,
): Promise<PlayLimits> {
  const data = await graphqlRequest(SIMULATE_SPEND_MUTATION, { amountCents }, {
    idempotencyKey,
  } satisfies GraphQLRequestOptions);
  return parseLimits(data["simulateSpend"]);
}

/** Same rule the server applies before a top-up: cap reached counts as blocked. */
export function isCapReached(limits: PlayLimits): boolean {
  return limits.dailyCapCents !== null && limits.spentTodayCents >= limits.dailyCapCents;
}

export function spendPercent(limits: PlayLimits): number {
  if (limits.dailyCapCents === null) return 0;
  if (limits.dailyCapCents <= 0) return 100;
  return Math.round((limits.spentTodayCents / limits.dailyCapCents) * 100);
}

/**
 * Mirrors `topUpCheck` in packages/core, which returns these reason codes. The
 * prototype has no top-up mutation in the contract, so the guard is local and
 * the copy says so rather than implying money moved.
 */
export function topUpBlockReason(limits: PlayLimits): string | null {
  if (limits.locked) {
    const capNote = isCapReached(limits) ? " Today's spend has also reached the cap." : "";
    return `The server flag locked=true is set, so topUpCheck returns the reason self_exclusion_or_lock.${capNote}`;
  }
  if (isCapReached(limits)) {
    return "Today's spend has reached the daily cap, so topUpCheck returns the reason daily_cap_reached.";
  }
  return null;
}
