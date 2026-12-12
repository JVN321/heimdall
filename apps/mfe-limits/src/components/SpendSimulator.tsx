import { Button } from "@resort/ui";

import { formatCents } from "../lib/format.js";
import { hintStyle, innerCardStyle, sectionLabelStyle, subtitleStyle, titleStyle } from "../theme.js";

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
 * spend and lets the server set `locked` inside its own transaction. It sits
 * under "Judge demo tools" so it never competes with the real action.
 */
export function SpendSimulator({ pendingAmount, onSpend }: SpendSimulatorProps) {
  return (
    <section style={innerCardStyle} aria-labelledby="limits-demo-heading">
      <p style={sectionLabelStyle}>Demo</p>
      <h3 id="limits-demo-heading" style={{ ...titleStyle, fontSize: 18, marginTop: 4 }}>
        Simulate spend
      </h3>
      <p style={{ ...subtitleStyle, marginTop: 4, fontSize: 13 }}>
        Records spend on the server; crossing the cap sets the lock.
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
              style={{ minHeight: 48 }}
            >
              {pending ? "Recording…" : amount.label}
            </Button>
          );
        })}
      </div>

      <p style={{ ...hintStyle, marginTop: 10 }}>
        Each click sends an Idempotency-Key. Largest single demo: {formatCents(50_000)}.
      </p>
    </section>
  );
}
