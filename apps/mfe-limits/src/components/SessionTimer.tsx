import { useEffect, useState } from "react";
import { CardContent, Icon, ShadcnCard } from "@resort/ui";

import { formatClock } from "../lib/format.js";
import { hintStyle, palette, sectionLabelStyle, titleStyle } from "../theme.js";

const RING_SIZE = 68;
const RING_RADIUS = 26;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

/**
 * Compact local reminder that starts when this card mounts. The server stores
 * the session limit but has no clock for it, so the copy says "reminder" and
 * never implies the timer is an enforced lock.
 */
export function SessionTimer({ limitMinutes }: { limitMinutes: number | null }) {
  const [startedAt] = useState(() => Date.now());
  const [now, setNow] = useState(startedAt);

  useEffect(() => {
    if (limitMinutes === null) return;
    const interval = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(interval);
  }, [limitMinutes]);

  if (limitMinutes === null) {
    return (
      <ShadcnCard className="hd-ui-card-flat" aria-labelledby="limits-no-timer">
        <CardContent style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <Icon name="clock" size={26} color={palette.inkFaint} />
          <div style={{ display: "grid", gap: 3, minWidth: 0 }}>
            <p style={sectionLabelStyle}>Session timer</p>
            <h3 id="limits-no-timer" style={{ ...titleStyle, fontSize: 20 }}>
              No timer
            </h3>
            <p style={hintStyle}>Set a session limit to start the timer.</p>
          </div>
        </CardContent>
      </ShadcnCard>
    );
  }

  const limitSeconds = limitMinutes * 60;
  const elapsed = Math.max(0, Math.floor((now - startedAt) / 1_000));
  const remaining = limitSeconds - elapsed;
  const exceeded = remaining <= 0;
  const nearlyDone = !exceeded && remaining <= 5 * 60;
  const progress = limitSeconds <= 0 ? 100 : Math.min(100, (elapsed / limitSeconds) * 100);
  const overSeconds = Math.max(0, elapsed - limitSeconds);
  const ringColor = exceeded ? palette.red : nearlyDone ? palette.orangeSoft : palette.orange;
  const label = exceeded ? "Time is up" : formatClock(remaining);

  const note = exceeded
    ? `${overSeconds > 0 ? `${formatClock(overSeconds)} over · ` : ""}take a break`
    : nearlyDone
      ? `Nearly up · limit ${formatClock(limitSeconds)}`
      : `Limit of ${formatClock(limitSeconds)}`;

  return (
    <ShadcnCard className="hd-ui-card-flat" aria-labelledby="limits-timer-heading">
      <CardContent style={{ display: "flex", alignItems: "center", gap: 14, minWidth: 0 }}>
        <div style={{ position: "relative", width: RING_SIZE, height: RING_SIZE, flexShrink: 0 }}>
          <svg
            width={RING_SIZE}
            height={RING_SIZE}
            viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}
            role="img"
            aria-label={
              exceeded
                ? "Session reminder: time is up"
                : `Session reminder: ${formatClock(remaining)} remaining`
            }
          >
            <circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_RADIUS}
              fill="none"
              stroke={palette.lineSoft}
              strokeWidth={6}
            />
            <circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_RADIUS}
              fill="none"
              stroke={ringColor}
              strokeWidth={6}
              strokeLinecap="round"
              strokeDasharray={`${RING_CIRCUMFERENCE} ${RING_CIRCUMFERENCE}`}
              strokeDashoffset={RING_CIRCUMFERENCE * (1 - progress / 100)}
              transform={`rotate(-90 ${RING_SIZE / 2} ${RING_SIZE / 2})`}
              style={{ filter: `drop-shadow(0 0 5px ${ringColor})` }}
            />
          </svg>
          <span
            aria-hidden="true"
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon name="clock" size={22} color={ringColor} />
          </span>
        </div>

        <div style={{ display: "grid", gap: 3, minWidth: 0 }}>
          <p style={sectionLabelStyle}>Session timer</p>
          <h3
            id="limits-timer-heading"
            style={{ ...titleStyle, fontSize: 24, fontVariantNumeric: "tabular-nums" }}
          >
            {label}
          </h3>
          <p style={hintStyle}>{note}</p>
        </div>
      </CardContent>
    </ShadcnCard>
  );
}
