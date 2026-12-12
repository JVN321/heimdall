import { ShadcnButton } from "@resort/ui";

import { sectionLabelStyle, subtitleStyle, titleStyle } from "../theme.js";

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
 * `simulateSpend` is a contracted mutation that records floor spend and lets
 * the server set `locked` inside its own transaction. It sits inside the
 * collapsed simulator so it never competes with "Adjust limit".
 */
export function SpendSimulator({ pendingAmount, onSpend }: SpendSimulatorProps) {
  return (
    <section aria-labelledby="limits-simulator-heading">
      <p style={sectionLabelStyle}>Floor spend</p>
      <h3 id="limits-simulator-heading" style={{ ...titleStyle, fontSize: 18, marginTop: 4 }}>
        Record spend
      </h3>
      <p style={{ ...subtitleStyle, marginTop: 4, fontSize: 13 }}>
        Applies to today&apos;s cap immediately.
      </p>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
        {QUICK_AMOUNTS.map((amount) => {
          const pending = pendingAmount === amount.cents;
          return (
            <ShadcnButton
              key={amount.cents}
              type="button"
              variant="outline"
              size="sm"
              disabled={pendingAmount !== null}
              onClick={() => onSpend(amount.cents)}
            >
              {pending ? "Recording…" : amount.label}
            </ShadcnButton>
          );
        })}
      </div>
    </section>
  );
}
