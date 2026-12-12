import pino from "pino";

/**
 * Structured JSON only. Pretty printing happens in the viewer, never on the
 * write path — OTel log correlation needs machine-readable fields.
 */
export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  base: { service: process.env.OTEL_SERVICE_NAME ?? "resort-local" },
  redact: {
    paths: ["req.headers.authorization", "req.headers.cookie", "*.password", "*.token"],
    censor: "[redacted]",
  },
});

export type LogContext = {
  requestId?: string;
  traceId?: string;
  accountId?: string;
  propertyId?: string;
  event?: string;
};

export function childLogger(context: LogContext) {
  return logger.child(context);
}
