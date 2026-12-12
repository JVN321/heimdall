import type { MiddlewareHandler } from "hono";

export type RequestVars = {
  requestId: string;
};

/**
 * Every request gets an id before any handler runs, so logs from the BFF,
 * the worker and the SSE frame can be joined later.
 */
export const requestContext: MiddlewareHandler<{ Variables: RequestVars }> = async (c, next) => {
  const requestId = c.req.header("x-request-id") ?? crypto.randomUUID();
  c.header("x-request-id", requestId);
  c.set("requestId", requestId);
  await next();
};
