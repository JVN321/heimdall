import { recordLimitLock, recordReservation, recordWalletCredit } from "./metrics.js";

/** The subset of an outbox/Kafka domain event observability needs. */
export type DomainEventLike = {
  type: string;
  payload: Record<string, unknown>;
};

function asNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" && value !== "" ? value : undefined;
}

/**
 * Business metrics are derived from the event stream, not from the BFF, so web,
 * mobile and the legacy cage ingress all count through the same code path.
 * Called by exactly one consumer group (`metrics`) — never by every worker.
 */
export function recordDomainEvent(event: DomainEventLike): void {
  switch (event.type) {
    case "wallet.credited": {
      const points = asNumber(event.payload.points);
      if (points !== undefined) {
        recordWalletCredit(points, asString(event.payload.source) ?? "UNKNOWN");
      }
      break;
    }
    case "reservation.created":
      recordReservation("created", asNumber(event.payload.seats) ?? 0);
      break;
    case "reservation.checked_in":
      recordReservation("checked_in", asNumber(event.payload.seats) ?? 0);
      break;
    case "reservation.cancelled":
      recordReservation("cancelled", asNumber(event.payload.seats) ?? 0);
      break;
    case "limit.updated":
      recordLimitLock("updated");
      break;
    case "limit.locked":
      recordLimitLock("locked");
      break;
    default:
      break;
  }
}
