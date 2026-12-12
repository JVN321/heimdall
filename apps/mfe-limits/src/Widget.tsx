import { Button } from "@resort/ui";

export type LimitsWidgetProps = {
  dailyCapCents: number;
  spentTodayCents: number;
  locked: boolean;
  sessionMinutes?: number;
};

/**
 * Self-set limits are enforced server-side, always group-wide (never per property).
 * This widget only reflects server state; it must never compute the lock itself.
 */
export function LimitsWidget({
  dailyCapCents,
  spentTodayCents,
  locked,
  sessionMinutes,
}: LimitsWidgetProps) {
  const used = Math.min(100, Math.round((spentTodayCents / Math.max(1, dailyCapCents)) * 100));

  return (
    <section style={{ border: `1px solid ${locked ? "#b3261e" : "#2b2b2b"}`, borderRadius: 12, padding: 16 }}>
      <p style={{ margin: 0, fontSize: 12, opacity: 0.6 }}>PLAY LIMITS · GROUP-WIDE</p>
      <h2 style={{ margin: "0.25rem 0" }}>{locked ? "Top-ups locked" : "Within your limit"}</h2>

      <p style={{ margin: "0.5rem 0", fontSize: 14 }}>
        ${(spentTodayCents / 100).toFixed(0)} of ${(dailyCapCents / 100).toFixed(0)} today
      </p>
      <div style={{ height: 8, background: "#222", borderRadius: 4 }}>
        <div
          style={{
            width: `${used}%`,
            height: "100%",
            borderRadius: 4,
            background: locked ? "#b3261e" : used > 80 ? "#e0b64a" : "#4caf7d",
          }}
        />
      </div>

      {sessionMinutes !== undefined ? (
        <p style={{ fontSize: 12, opacity: 0.7, margin: "0.75rem 0 0" }}>
          Session reminder in {sessionMinutes} min
        </p>
      ) : null}

      <div style={{ marginTop: 12, display: "flex", gap: 8 }}>
        <Button variant={locked ? "ghost" : "primary"} disabled={locked}>
          Top up wallet
        </Button>
        <Button variant="danger">Self-lock now</Button>
      </div>
    </section>
  );
}
