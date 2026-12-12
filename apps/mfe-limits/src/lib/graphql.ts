/**
 * GraphQL transport for the play-limits remote.
 *
 * The shell proxies `/graphql` to the BFF, so every call is same-origin and the
 * HttpOnly session cookie travels with `credentials: "include"`. Mutations get
 * a per-attempt `Idempotency-Key` header even where the BFF tolerates a missing
 * one, so a retried request can never double-apply a limit or spend.
 */

import { apiUrl, authHeaders } from "@resort/ui";

export type GraphQLRequestOptions = {
  /** Stable key for retry-safe mutations (`setLimits`, `simulateSpend`). */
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

export function isRecord(value: unknown): value is Record<string, unknown> {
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
 * Executes one document and returns the `data` object.
 *
 * GraphQL errors arrive inside a 200 response, so the envelope is inspected
 * before the HTTP status: callers branch on `extensions.code` (`unauthorized`,
 * `invalid_state`, …) instead of parsing prose. Callers parse the individual
 * fields, which keeps the transport free of `any` casts.
 */
export async function graphqlRequest(
  query: string,
  variables?: Record<string, unknown>,
  options: GraphQLRequestOptions = {},
): Promise<Record<string, unknown>> {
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
      "Cannot reach the resort server. Start the web BFF (pnpm dev) and retry.",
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
    throw new GraphQLRequestError(
      response.status === 404
        ? "The GraphQL endpoint is not reachable from this origin. Open the widget inside the web shell."
        : `Request failed (${response.status})`,
      { code: "http_error", status: response.status },
    );
  }

  const data = isRecord(body) ? body.data : undefined;
  if (!isRecord(data)) {
    throw new GraphQLRequestError("The server returned an empty response.", {
      code: "empty_response",
      status: response.status,
    });
  }

  return data;
}

/** Error text that is safe to render; never leaks a stack or server internals. */
export function describeError(error: unknown): string {
  if (error instanceof GraphQLRequestError) return error.message;
  if (error instanceof Error) return error.message;
  return "Something went wrong. Try again.";
}

/** Per-attempt key for mutations that must replay instead of double-writing. */
export function createIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
