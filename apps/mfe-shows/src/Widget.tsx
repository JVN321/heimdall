import { Button } from "@resort/ui";

export type ShowsWidgetProps = {
  showName: string;
  seatsLeft: number;
  priceCents: number;
  boostMultiplierBps?: number;
  basePoints?: number;
};

/**
 * The boost badge is the point of this card: the guest sees the extra points
 * before paying, and the number is computed by the same quoteEarn() the ledger
 * uses. Wiring lands in P3/P5; the props are already the commit shape.
 */
export function ShowsWidget({
  showName,
  seatsLeft,
  priceCents,
  boostMultiplierBps = 10_000,
  basePoints = 0,
}: ShowsWidgetProps) {
  const dollars = (priceCents / 100).toFixed(0);
  const totalPoints = Math.floor((basePoints * boostMultiplierBps) / 10_000);
  const boosted = boostMultiplierBps > 10_000;

  return (
    <section style={{ border: "1px solid #2b2b2b", borderRadius: 12, padding: 16 }}>
      <p style={{ margin: 0, fontSize: 12, opacity: 0.6 }}>{seatsLeft} seats left</p>
      <h2 style={{ margin: "0.25rem 0" }}>{showName}</h2>
      <p style={{ margin: "0.25rem 0 0.75rem" }}>${dollars} · digital QR pass</p>

      {boosted ? (
        <p style={{ margin: "0 0 8px", color: "#e0b64a", fontWeight: 600 }}>
          {Math.round(boostMultiplierBps / 10_000)}x points at this property
        </p>
      ) : null}

      <p style={{ margin: "0 0 12px", fontSize: 14 }}>
        You will earn <strong>{totalPoints.toLocaleString()} pts</strong>
      </p>

      <Button>Book now</Button>
    </section>
  );
}
