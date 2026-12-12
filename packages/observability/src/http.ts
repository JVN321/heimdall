import { SpanStatusCode, context, trace } from "@opentelemetry/api";

import { metricsSnapshot, recordHttpRequest } from "./metrics.js";

export type FetchHandler = (request: Request) => Response | Promise<Response>;

export type InstrumentFetchOptions = {
  /** Only used for logs/metadata; the span resource already carries the service. */
  serviceName: string;
  /** Path that answers with the in-process metric snapshot. */
  metricsPath?: string;
};

const DEFAULT_METRICS_PATH = "/metrics";
const FAULT_HEADER = "x-observe-fault-ms";
const FAULT_MAX_MS = 5_000;

function isIdSegment(segment: string): boolean {
  return /^\d+$/.test(segment) || /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(segment) || /^[0-9a-f]{16,}$/i.test(segment);
}

/**
 * Low-cardinality label for metrics: `/api/v1/reservations/<uuid>/check-in`
 * becomes `/api/v1/reservations/:id/check-in`. Never use the raw URL — account
 * and reservation ids would explode Prometheus series.
 */
export function routeForPath(pathname: string): string {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (path === "" || path === "/") return "/";
  const segments = path.split("/").filter(Boolean).slice(0, 6);
  const normalised = segments.map((segment) => (isIdSegment(segment) ? ":id" : segment));
  return `/${normalised.join("/")}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function metricsResponse(): Response {
  return new Response(`${JSON.stringify(metricsSnapshot(), null, 2)}\n`, {
    status: 200,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

/**
 * Wraps a Hono `app.fetch` with RED metrics, the `/metrics` snapshot and the
 * optional alert drill hook. Spans come from OTel's HttpInstrumentation — this
 * wrapper deliberately does not create a second request span.
 */
export function instrumentFetch(handler: FetchHandler, options: InstrumentFetchOptions): FetchHandler {
  const metricsPath = options.metricsPath ?? DEFAULT_METRICS_PATH;
  const faultEnabled = process.env.OBSERVE_FAULT_ENABLED === "true";

  return async (request: Request): Promise<Response> => {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === metricsPath) return metricsResponse();

    // Measured end-to-end on purpose: a drill that is excluded from the
    // histogram would "fire" an alert on data the platform never emitted.
    const startedAt = performance.now();

    // Deterministic alert drills only. Off unless OBSERVE_FAULT_ENABLED=true,
    // because a latency knob that is always on is a backdoor, not a drill.
    if (faultEnabled) {
      const requested = Number(request.headers.get(FAULT_HEADER) ?? "");
      if (Number.isFinite(requested) && requested > 0) {
        await sleep(Math.min(requested, FAULT_MAX_MS));
      }
    }

    const route = routeForPath(url.pathname);
    // The auto-instrumented server span starts before Hono knows the route.
    // Renaming it here gives Tempo a readable `GET /healthz` without adding a
    // second, duplicate span for the same request.
    const span = trace.getSpan(context.active());
    const traceId = span?.spanContext().traceId;
    if (span) {
      span.updateName(`${request.method} ${route}`);
      span.setAttribute("http.route", route);
    }

    let status = 500;
    try {
      const response = await handler(request);
      status = response.status;
      span?.setAttribute("http.response.status_code", status);
      if (traceId) {
        // Same trace id the span used, captured before the handler ran, so a
        // context restore mid-request cannot silently drop the header.
        try {
          response.headers.set("x-trace-id", traceId);
          return response;
        } catch {
          const headers = new Headers(response.headers);
          headers.set("x-trace-id", traceId);
          return new Response(response.body, {
            status: response.status,
            statusText: response.statusText,
            headers,
          });
        }
      }
      return response;
    } catch (error) {
      span?.setStatus({
        code: SpanStatusCode.ERROR,
        message: error instanceof Error ? error.message : String(error),
      });
      throw error;
    } finally {
      recordHttpRequest({
        method: request.method,
        route,
        status,
        durationMs: performance.now() - startedAt,
      });
    }
  };
}
