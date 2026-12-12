import type { Tier } from "@resort/contracts";
import { Button } from "@resort/ui";

export type LoyaltyWidgetProps = {
  tier: Tier;
  points: number;
  nextTierAt?: number;
  propertyName?: string;
};

/**
 * P0 surface only. Live data, the ledger and boost admin are wired in P1/P3/P5.
 * The props already match the contracts so the remote API will not change.
 */
export function LoyaltyWidget({ tier, points, nextTierAt, propertyName }: LoyaltyWidgetProps) {
  const progress = nextTierAt && nextTierAt > 0 ? Math.min(100, Math.round((points / nextTierAt) * 100)) : 100;

  return (
    <section style={{ border: "1px solid #2b2b2b", borderRadius: 12, padding: 16 }}>
      <p style={{ margin: 0, fontSize: 12, letterSpacing: 2, opacity: 0.6 }}>
        {propertyName ?? "RESORT GROUP"}
      </p>
      <h2 style={{ margin: "0.25rem 0" }}>{tier} member</h2>
      <p style={{ fontSize: 28, margin: "0.5rem 0" }}>{points.toLocaleString()} pts</p>
      <div style={{ height: 6, background: "#222", borderRadius: 3 }}>
        <div style={{ width: `${progress}%`, height: "100%", background: "#b8860b", borderRadius: 3 }} />
      </div>
      <p style={{ fontSize: 12, opacity: 0.6 }}>
        {progress}% to the next tier{nextTierAt ? ` at ${nextTierAt.toLocaleString()} pts` : ""}
      </p>
      <Button>Redeem a perk</Button>
    </section>
  );
}
