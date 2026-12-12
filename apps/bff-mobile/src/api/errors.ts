import { createHash } from "node:crypto";

import type { Hook } from "@hono/zod-openapi";

import type { AppEnv } from "./types.js";

/** The complete public error vocabulary. Anything else is a bug. */
export type ApiErrorCode =
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "sold_out"
  | "insufficient_points"
  | "invalid_state"
  | "validation_error"
  | "internal_error";

export type ErrorDetail = { path: string[]; message: string };

export type ErrorBody = {
  error: { code: ApiErrorCode; message: string; details?: ErrorDetail[] };
};

export function errorBody(code: ApiErrorCode, message: string, details?: ErrorDetail[]): ErrorBody {
  return {
    error: {
      code,
      message,
      ...(details && details.length > 0 ? { details } : {}),
    },
  };
}

/**
 * Every route uses the same validation hook, so a malformed body/query/header
 * can never fall through to Hono's default plain-text 400.
 */
export const validationHook: Hook<unknown, AppEnv, string, Response | void> = (result, c) => {
  if (result.success) return;
  return c.json(
    errorBody(
      "validation_error",
      "Request validation failed",
      result.error.issues.map((issue) => ({
        path: issue.path.map((part) => String(part)),
        message: issue.message,
      })),
    ),
    400,
  );
};

/** Strong validator for cacheable GETs; the ETag is stable for identical JSON. */
export function etagFor(body: unknown): string {
  const digest = createHash("sha256").update(JSON.stringify(body)).digest("base64url");
  return `"${digest.slice(0, 32)}"`;
}

export function matchesEtag(ifNoneMatch: string | undefined, etag: string): boolean {
  if (!ifNoneMatch) return false;
  return ifNoneMatch.split(",").some((candidate) => candidate.trim().replace(/^W\//, "") === etag);
}
