import type { BadgeProps, ProgressTone } from "@resort/ui";
import {
  Badge,
  CardContent,
  CardHeader,
  CardTitle,
  Progress,
  ShadcnCard,
} from "@resort/ui";

import { formatCents } from "../lib/format.js";
import { isCapReached, spendPercent, type PlayLimits } from "../lib/limits.js";
import { hintStyle, palette, sectionLabelStyle } from "../theme.js";

export type MeterStatus = {
  /** The state as a word, so colour is never the only carrier of meaning. */
  word: string;
  /** Badge tone: green within limit, orange near cap, red locked/cap. */
  badge: NonNullable<BadgeProps["variant"]>;
  bar: ProgressTone;
};

export function meterStatus(limits: PlayLimits, percent: number): MeterStatus {
  if (limits.locked) return { word: "Locked", badge: "red", bar: "red" };
  if (isCapReached(limits)) return { word: "Cap reached", badge: "red", bar: "red" };
  if (limits.dailyCapCents === null) return { word: "No cap", badge: "quiet", bar: "ink" };
  if (percent >= 80) return { word: "Near cap", badge: "yellow", bar: "orange" };
  return { word: "Within limit", badge: "success", bar: "orange" };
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
    <ShadcnCard className="hd-ui-card-flat" aria-labelledby="limits-meter-heading">
      <CardHeader>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
          }}
        >
          <p style={sectionLabelStyle}>Daily cap</p>
          <Badge variant={status.badge}>{status.word}</Badge>
        </div>
        <CardTitle id="limits-meter-heading" style={{ fontVariantNumeric: "tabular-nums" }}>
          {hasCap ? `${percent}% used` : "No cap set"}
        </CardTitle>
      </CardHeader>

      <CardContent style={{ display: "grid", gap: 14 }}>
        <Progress
          value={hasCap ? Math.min(100, Math.max(0, percent)) / 100 : 0}
          tone={status.bar}
          height={14}
          aria-label="Spent today against the daily cap"
          aria-valuetext={
            hasCap
              ? `${formatCents(limits.spentTodayCents)} of ${formatCents(limits.dailyCapCents ?? 0)}`
              : `${formatCents(limits.spentTodayCents)} spent`
          }
        />

        <dl
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 12,
            margin: 0,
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
      </CardContent>
    </ShadcnCard>
  );
}
