/** Service name for a process; `OTEL_SERVICE_NAME` wins over the code default. */
export function serviceNameFromEnv(fallback: string): string {
  return process.env.OTEL_SERVICE_NAME ?? fallback;
}
