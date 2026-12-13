/**
 * GraphQL transport for the shows remote.
 *
 * The BFF is same-origin in every deployment shape: the shell's dev proxy
 * forwards `/graphql` to :4001 and production serves both behind one origin.
 * `credentials: "include"` is therefore what carries the HttpOnly session
 * cookie; the widget never sees or stores the token.
 */

import { apiUrl, authHeaders } from "@resort/ui";

export type GraphQLRequestOptions = {
  /** Stable key for retry-safe mutations (`bookShow`). */
  idempotencyKey?: string;
  signal?: AbortSignal;
};

type GraphQLErrorPayload = {
  message: string;
  extensions?: Record<string, unknown>;
};

export class GraphQLRequestError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details: Record<string, unknown>;

  constructor(
    message: string,
    options: { code?: string; status?: number; details?: Record<string, unknown> } = {},
  ) {
    super(message);
    this.name = "GraphQLRequestError";
    this.code = options.code ?? "graphql_error";
    this.status = options.status ?? 200;
    this.details = options.details ?? {};
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function toErrorPayloads(value: unknown): GraphQLErrorPayload[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): GraphQLErrorPayload[] => {
    if (!isRecord(entry) || typeof entry.message !== "string") return [];
    return [
      {
        message: entry.message,
        extensions: isRecord(entry.extensions) ? entry.extensions : undefined,
      },
    ];
  });
}

/**
 * Executes one document and unwraps `data`.
 *
 * GraphQL errors arrive in a 200 response, so the envelope is inspected before
 * the HTTP status: callers branch on `extensions.code` (`sold_out`,
 * `unauthorized`, …) instead of parsing prose.
 */
export async function graphqlRequest<T>(
  query: string,
  variables?: Record<string, unknown>,
  options: GraphQLRequestOptions = {},
): Promise<T> {
  const headers: Record<string, string> = {
    accept: "application/json",
    "content-type": "application/json",
    ...authHeaders(),
  };
  if (options.idempotencyKey) headers["Idempotency-Key"] = options.idempotencyKey;

  let response: Response;
  try {
    response = await fetch(apiUrl("/graphql"), {
      method: "POST",
      credentials: "include",
      headers,
      body: JSON.stringify(variables ? { query, variables } : { query }),
      signal: options.signal,
    });
  } catch (error) {
    throw new GraphQLRequestError(
      "Cannot reach the resort server. Check that the BFF is running.",
      {
        code: "network_error",
        details: { cause: error instanceof Error ? error.message : String(error) },
      },
    );
  }

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // A proxy error page may not be JSON; the status check below reports it.
  }

  const [firstError] = toErrorPayloads(isRecord(body) ? body.errors : undefined);
  if (firstError) {
    const extensions = firstError.extensions ?? {};
    throw new GraphQLRequestError(firstError.message, {
      code: typeof extensions.code === "string" ? extensions.code : "graphql_error",
      status: response.status,
      details: extensions,
    });
  }

  if (!response.ok) {
    throw new GraphQLRequestError(`Request failed (${response.status})`, {
      code: "http_error",
      status: response.status,
    });
  }

  const data = isRecord(body) ? body.data : undefined;
  if (data === undefined || data === null) {
    throw new GraphQLRequestError("The server returned an empty response.", {
      code: "empty_response",
      status: response.status,
    });
  }

  return data as T;
}

/** Error text that is safe to render; never leaks a stack or server internals. */
export function describeError(error: unknown): string {
  if (error instanceof GraphQLRequestError) return error.message;
  if (error instanceof Error) return error.message;
  return "Something went wrong. Try again.";
}

/**
 * Booking failures that the guest can act on. Stored value is debited in the
 * same transaction as the reservation, so an under-funded wallet is a normal
 * outcome with a next step, not a transport error.
 */
export function describeBookingError(error: unknown): string {
  if (error instanceof GraphQLRequestError && error.code === "insufficient_funds") {
    return "Not enough stored value for this booking. Top up in Limits, then try again.";
  }
  return describeError(error);
}

/** True when the session cookie is missing/expired, so the UI can offer sign-in. */
export function isUnauthorizedError(error: unknown): boolean {
  if (!(error instanceof GraphQLRequestError)) return false;
  return error.code === "unauthorized" || error.status === 401;
}

/** Per-attempt key for mutations that must replay instead of double-writing. */
export function createIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
