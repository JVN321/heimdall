import { ShadcnButton } from "@resort/ui";

import { formatCents } from "../lib/format.js";
import { quickSpendOptions } from "../lib/spend.js";
import { hintStyle, palette, sectionLabelStyle, subtitleStyle, titleStyle } from "../theme.js";

type SpendSimulatorProps = {
  /** Server-read cash balance; null until the wallet query resolves. */
  cashBalanceCents: number | null;
  pendingAmount: number | null;
  onSpend: (amountCents: number) => void;
};

/**
 * `simulateSpend` is a contracted mutation that records floor spend, debits the
 * stored-value cash balance and lets the server set `locked` inside its own
 * transaction. It sits inside the collapsed simulator so it never competes with
 * "Adjust limit".
 */
export function SpendSimulator({
  cashBalanceCents,
  pendingAmount,
  onSpend,
}: SpendSimulatorProps) {
  const options = quickSpendOptions(cashBalanceCents);
  const blockedOption = options.find((option) => !option.affordable);

  return (
    <section aria-labelledby="limits-simulator-heading">
      <p style={sectionLabelStyle}>Floor spend</p>
      <h3 id="limits-simulator-heading" style={{ ...titleStyle, fontSize: 18, marginTop: 4 }}>
        Record spend
      </h3>
      <p style={{ ...subtitleStyle, marginTop: 4, fontSize: 13 }}>
        Applies to today&apos;s cap immediately.
      </p>
      <p
        style={{
          ...hintStyle,
          marginTop: 8,
          fontSize: 13,
          color: palette.ink,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        Cash balance{" "}
        <strong>{cashBalanceCents === null ? "—" : formatCents(cashBalanceCents)}</strong>
      </p>

      <div
        role="group"
        aria-label="Quick spend amounts"
        aria-describedby={blockedOption ? "limits-simulator-blocked" : undefined}
        style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}
      >
        {options.map((option) => {
          const pending = pendingAmount === option.cents;
          return (
            <ShadcnButton
              key={option.cents}
              type="button"
              variant="outline"
              size="sm"
              disabled={pendingAmount !== null || !option.affordable}
              title={option.blockedReason ?? undefined}
              onClick={() => onSpend(option.cents)}
            >
              {pending ? "Recording…" : option.label}
            </ShadcnButton>
          );
        })}
      </div>

      {blockedOption ? (
        <p id="limits-simulator-blocked" style={{ ...hintStyle, marginTop: 8 }}>
          Top up to spend {blockedOption.label}.
        </p>
      ) : null}
    </section>
  );
}
