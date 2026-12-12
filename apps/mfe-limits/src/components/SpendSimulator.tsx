import { Button } from "@resort/ui";

import { formatCents } from "../lib/format.js";
import {
  hintStyle,
  innerCardStyle,
  palette,
  sectionLabelStyle,
  subtitleStyle,
  titleStyle,
} from "../theme.js";

const QUICK_AMOUNTS = [
  { label: "$100", cents: 10_000 },
  { label: "$250", cents: 25_000 },
  { label: "$500", cents: 50_000 },
] as const;

type SpendSimulatorProps = {
  pendingAmount: number | null;
  onSpend: (amountCents: number) => void;
};

/**
 * Demo-only lever: `simulateSpend` is a contracted mutation that records floor
 * spend and lets the server set `locked` inside its own transaction.
 */
export function SpendSimulator({ pendingAmount, onSpend }: SpendSimulatorProps) {
  return (
    <section style={innerCardStyle} aria-labelledby="limits-demo-heading">
      <p style={sectionLabelStyle}>Demo lever</p>
      <h3 id="limits-demo-heading" style={{ ...titleStyle, fontSize: 18 }}>
        Simulate gaming spend
      </h3>
      <p style={{ ...subtitleStyle, marginTop: 6, fontSize: 12.5 }}>
        Adds spend on the server and refreshes the meter from the mutation response. Cross the cap
        and the server sets <code>locked=true</code> — that is the instant lock you are watching
        for.
      </p>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
        {QUICK_AMOUNTS.map((amount) => {
          const pending = pendingAmount === amount.cents;
          return (
            <Button
              key={amount.cents}
              type="button"
              variant="ghost"
              disabled={pendingAmount !== null}
              onClick={() => onSpend(amount.cents)}
              style={{
                padding: "8px 14px",
                fontSize: 13.5,
                color: palette.goldBright,
                borderColor: palette.gold,
                background: palette.goldWash,
              }}
            >
              {pending ? "Recording…" : amount.label}
            </Button>
          );
        })}
      </div>

      <p style={{ ...hintStyle, marginTop: 10 }}>
        Still accepted after the lock: the server lock stops top-ups, not recorded spend. Each click
        sends a fresh <code>Idempotency-Key</code>. Largest single demo: {formatCents(50_000)}.
      </p>
    </section>
  );
}
