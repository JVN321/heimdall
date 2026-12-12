/**
 * GraphQL transport for the loyalty remote.
 *
 * The BFF is same-origin in every deployment shape: the shell's dev proxy
 * forwards `/graphql` to :4001 and production serves both behind one origin.
 * `credentials: "include"` therefore carries the HttpOnly session cookie; this
 * remote never sees the token.
 */

import { apiUrl, authHeaders } from "@resort/ui";

export type GraphQLRequestOptions = {
  /** Stable per-attempt key for retry-safe mutations. */
  idempotencyKey?: string;
  signal?: AbortSignal;
};

type GraphQLErrorPayload = {
  message: string;
  extensions?: Record<string, unknown>;
};

type GraphQLResponseEnvelope = {
  data?: unknown;
  errors?: unknown;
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
 * GraphQL errors arrive in a 200 envelope, so the envelope is inspected before
 * the HTTP status; callers branch on `extensions.code` (`unauthorized`,
 * `insufficient_points`, …) rather than parsing prose.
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
    // A proxy error page is not JSON; the status check below reports it.
  }

  const envelope: GraphQLResponseEnvelope = isRecord(body) ? body : {};
  const [firstError] = toErrorPayloads(envelope.errors);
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

  if (envelope.data === undefined || envelope.data === null) {
    throw new GraphQLRequestError("The server returned an empty response.", {
      code: "empty_response",
      status: response.status,
    });
  }

  return envelope.data as T;
}

/** Error text safe to render; never leaks a stack or server internals. */
export function describeError(error: unknown): string {
  if (error instanceof GraphQLRequestError) return error.message;
  if (error instanceof Error) return error.message;
  return "Something went wrong. Try again.";
}

export function isUnauthorized(error: unknown): boolean {
  return error instanceof GraphQLRequestError && error.code === "unauthorized";
}

/** Fresh key per attempt so a retried redemption replays instead of double-writing. */
export function createIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  // Older insecure-context browsers lack randomUUID; a monotonic fallback keeps
  // the header well-formed without pulling in a UUID dependency.
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
