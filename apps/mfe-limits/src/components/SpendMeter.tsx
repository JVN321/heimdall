import { Pill, ProgressBar, type BarTone, type PillTone } from "@resort/ui";

import { formatCents } from "../lib/format.js";
import { isCapReached, spendPercent, type PlayLimits } from "../lib/limits.js";
import { hintStyle, innerCardStyle, palette, sectionLabelStyle, titleStyle } from "../theme.js";

export type MeterStatus = {
  /** The state as a word, so colour is never the only carrier of meaning. */
  word: string;
  /** Pill and bar share one tone: blue < 80%, yellow 80–99%, red locked/cap. */
  tone: PillTone;
  bar: BarTone;
};

export function meterStatus(limits: PlayLimits, percent: number): MeterStatus {
  if (limits.locked) return { word: "Locked", tone: "red", bar: "red" };
  if (isCapReached(limits)) return { word: "Cap reached", tone: "red", bar: "red" };
  if (limits.dailyCapCents === null) return { word: "No cap", tone: "quiet", bar: "ink" };
  // Progress is champagne gold on the glass track; red is reserved for a lock.
  if (percent >= 80) return { word: "Near cap", tone: "yellow", bar: "yellow" };
  return { word: "Within limit", tone: "blue", bar: "yellow" };
}

/**
 * One prominent cap bar. The server owns the numbers; this card only prints
 * them and never derives a second counter.
 */
export function SpendMeter({ limits }: { limits: PlayLimits }) {
  const percent = spendPercent(limits);
  const status = meterStatus(limits, percent);
  const hasCap = limits.dailyCapCents !== null;
  const remaining = hasCap
    ? Math.max(0, (limits.dailyCapCents ?? 0) - limits.spentTodayCents)
    : null;

  return (
    <section style={innerCardStyle} aria-labelledby="limits-meter-heading">
      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <div>
          <p style={sectionLabelStyle}>Daily cap</p>
          <h3 id="limits-meter-heading" style={{ ...titleStyle, fontSize: 20, marginTop: 4 }}>
            {hasCap ? `${percent}% used` : "No cap set"}
          </h3>
        </div>
        <Pill tone={status.tone}>{status.word}</Pill>
      </div>

      <div style={{ marginTop: 14 }}>
        <ProgressBar
          value={hasCap ? Math.min(100, Math.max(0, percent)) / 100 : 0}
          tone={status.bar}
          height={16}
          label="Spent today against the group-wide cap"
          valueText={
            hasCap
              ? `${formatCents(limits.spentTodayCents)} of ${formatCents(limits.dailyCapCents ?? 0)}`
              : `${formatCents(limits.spentTodayCents)} spent`
          }
        />
      </div>

      <dl
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 12,
          margin: "14px 0 0",
        }}
      >
        <div>
          <dt style={hintStyle}>Remaining</dt>
          <dd
            style={{
              margin: "2px 0 0",
              fontFamily: "inherit",
              fontSize: 20,
              fontWeight: 600,
              fontVariantNumeric: "tabular-nums",
              color: palette.ink,
            }}
          >
            {remaining === null ? "—" : formatCents(remaining)}
          </dd>
        </div>
        <div>
          <dt style={hintStyle}>Daily cap</dt>
          <dd
            style={{
              margin: "2px 0 0",
              fontFamily: "inherit",
              fontSize: 20,
              fontWeight: 600,
              fontVariantNumeric: "tabular-nums",
              color: palette.ink,
            }}
          >
            {hasCap ? formatCents(limits.dailyCapCents ?? 0) : "None"}
          </dd>
        </div>
      </dl>

      <p style={{ ...hintStyle, marginTop: 12 }}>
        {status.word}: spending is recorded by the server at every property.
      </p>
    </section>
  );
}
