import { useEffect, useState } from "react";

import { formatClock } from "../lib/format.js";
import { innerCardStyle, palette, sectionLabelStyle, subtitleStyle, titleStyle } from "../theme.js";

/**
 * Client-side reminder that starts when this card mounts. The server stores
 * the limit but has no clock of its own for the session, so the copy says
 * "since this card loaded" instead of implying enforcement it cannot prove.
 */
export function SessionTimer({ limitMinutes }: { limitMinutes: number | null }) {
  const [startedAt] = useState(() => Date.now());
  const [now, setNow] = useState(startedAt);

  useEffect(() => {
    if (limitMinutes === null) return;
    const interval = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(interval);
  }, [limitMinutes]);

  if (limitMinutes === null) return null;

  const limitSeconds = limitMinutes * 60;
  const elapsed = Math.max(0, Math.floor((now - startedAt) / 1_000));
  const remaining = limitSeconds - elapsed;
  const exceeded = remaining <= 0;
  const nearlyDone = !exceeded && remaining <= 5 * 60;
  const progress = limitSeconds <= 0 ? 100 : Math.min(100, (elapsed / limitSeconds) * 100);
  const color = exceeded ? palette.danger : nearlyDone ? palette.amber : palette.goldBright;

  return (
    <section style={innerCardStyle} aria-labelledby="limits-timer-heading">
      <p style={sectionLabelStyle}>Session timer</p>
      <h3 id="limits-timer-heading" style={{ ...titleStyle, fontSize: 18 }}>
        {exceeded ? "Session limit exceeded" : `${formatClock(remaining)} remaining`}
      </h3>

      <p style={{ ...subtitleStyle, marginTop: 8, fontSize: 13 }}>
        Limit {formatClock(limitSeconds)} · elapsed {formatClock(elapsed)} · since this card loaded
      </p>

      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress)}
        aria-label="Session time against the self-set session limit"
        style={{
          marginTop: 10,
          height: 8,
          borderRadius: 999,
          background: "#222",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${progress}%`,
            height: "100%",
            borderRadius: 999,
            background: color,
            transition: "width 1s linear, background 320ms ease",
          }}
        />
      </div>

      {exceeded ? (
        <p
          role="alert"
          style={{ margin: "10px 0 0", fontSize: 13, lineHeight: 1.5, color: palette.danger }}
        >
          <strong>
            Session limit reached — take a break ({formatClock(elapsed - limitSeconds)} over).
          </strong>{" "}
          This reminder runs locally and resets when the widget remounts; the daily cap and the
          server lock remain the enforced controls.
        </p>
      ) : nearlyDone ? (
        <p style={{ margin: "10px 0 0", fontSize: 12.5, color: palette.amber }}>
          Five minutes or less left on your session reminder.
        </p>
      ) : (
        <p style={{ margin: "10px 0 0", fontSize: 11.5, color: palette.faint }}>
          A self-set reminder, not a lock. The cap below is the control the server enforces.
        </p>
      )}
    </section>
  );
}
