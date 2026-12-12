import { SpanKind, SpanStatusCode, context, propagation, trace } from "@opentelemetry/api";
import type { Attributes, Link, Span, SpanContext, TraceFlags } from "@opentelemetry/api";

const TRACER_NAME = "heimdall";
const TRACEPARENT_PATTERN = /^([0-9a-f]{2})-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$/i;
const ZERO_TRACE_ID = "00000000000000000000000000000000";
const ZERO_SPAN_ID = "0000000000000000";

/** String kinds keep app code free of a direct `@opentelemetry/api` dependency. */
export type SpanKindName = "internal" | "server" | "client" | "producer" | "consumer";

const SPAN_KINDS: Record<SpanKindName, SpanKind> = {
  internal: SpanKind.INTERNAL,
  server: SpanKind.SERVER,
  client: SpanKind.CLIENT,
  producer: SpanKind.PRODUCER,
  consumer: SpanKind.CONSUMER,
};

export function tracer() {
  return trace.getTracer(TRACER_NAME);
}

export type SpanConfig = {
  kind?: SpanKindName;
  links?: Link[];
};

/**
 * Runs `fn` inside an active span. Without an SDK the tracer is a no-op proxy,
 * so this costs a callback and nothing else. Domain code should use this shape
 * too — it keeps `packages/core` free of exporter wiring.
 */
export async function withSpan<T>(
  name: string,
  attributes: Attributes,
  fn: (span: Span) => Promise<T> | T,
  options: SpanConfig = {},
): Promise<T> {
  return tracer().startActiveSpan(
    name,
    {
      kind: SPAN_KINDS[options.kind ?? "internal"],
      attributes,
      links: options.links ?? [],
    },
    async (span) => {
      try {
        return await fn(span);
      } catch (error) {
        span.recordException(error instanceof Error ? error : String(error));
        span.setStatus({
          code: SpanStatusCode.ERROR,
          message: error instanceof Error ? error.message : String(error),
        });
        throw error;
      } finally {
        span.end();
      }
    },
  );
}

/** For work that outlives a request (SSE connections), end the span yourself. */
export function startManualSpan(name: string, attributes: Attributes, options: SpanConfig = {}): Span {
  return tracer().startSpan(name, {
    kind: SPAN_KINDS[options.kind ?? "internal"],
    attributes,
    links: options.links ?? [],
  });
}

export function currentTraceId(): string | undefined {
  const spanContext = trace.getSpan(context.active())?.spanContext();
  return spanContext?.traceId;
}

/** Serializes the active context as W3C `traceparent`, or undefined when off. */
export function injectTraceparent(): string | undefined {
  const carrier: Record<string, string> = {};
  propagation.inject(context.active(), carrier);
  return carrier.traceparent;
}

/**
 * Strict W3C parse: version, 32-hex trace id, 16-hex span id, 2-hex flags.
 * Returns undefined for anything malformed so a bad producer cannot poison a trace.
 */
export function parseTraceparent(value: string | null | undefined): SpanContext | undefined {
  if (!value) return undefined;
  const match = TRACEPARENT_PATTERN.exec(value.trim());
  if (!match) return undefined;
  const [, version, traceId, spanId, flags] = match;
  if (!version || !traceId || !spanId || !flags) return undefined;
  if (version.toLowerCase() === "ff") return undefined;
  if (traceId === ZERO_TRACE_ID || spanId === ZERO_SPAN_ID) return undefined;
  return {
    traceId: traceId.toLowerCase(),
    spanId: spanId.toLowerCase(),
    traceFlags: Number.parseInt(flags, 16) as TraceFlags,
    isRemote: true,
  };
}

/**
 * Async consumers do not continue the producer's span; they link to it.
 * A link is the OTel-correct model for "this event came from that trace".
 */
export function linkFromTraceparent(value: string | null | undefined): Link | undefined {
  const spanContext = parseTraceparent(value);
  if (!spanContext) return undefined;
  return { context: spanContext, attributes: { "link.reason": "outbox-producer" } };
}
