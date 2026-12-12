import { formatCents } from "../lib/format.js";
import { isCapReached, spendPercent, type PlayLimits } from "../lib/limits.js";
import { innerCardStyle, palette, sectionLabelStyle, subtitleStyle, titleStyle } from "../theme.js";

type MeterTone = "green" | "amber" | "red";

function toneFor(limits: PlayLimits, percent: number): MeterTone {
  if (limits.locked || isCapReached(limits)) return "red";
  return percent >= 80 ? "amber" : "green";
}

const toneColor: Record<MeterTone, string> = {
  green: palette.green,
  amber: palette.amber,
  red: palette.danger,
};

const toneLabel: Record<MeterTone, string> = {
  green: "Under 80% of cap",
  amber: "80% or more of cap",
  red: "Cap reached or locked",
};

export function SpendMeter({ limits }: { limits: PlayLimits }) {
  const percent = spendPercent(limits);
  const tone = toneFor(limits, percent);
  const color = toneColor[tone];
  const width = limits.dailyCapCents === null ? 0 : Math.min(100, Math.max(0, percent));
  const capReached = isCapReached(limits);

  return (
    <section style={innerCardStyle} aria-labelledby="limits-meter-heading">
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          justifyContent: "space-between",
          gap: 10,
        }}
      >
        <div>
          <p style={sectionLabelStyle}>Daily spend meter</p>
          <h3 id="limits-meter-heading" style={{ ...titleStyle, fontSize: 18 }}>
            {limits.dailyCapCents === null ? "No cap set" : `${percent}% of your daily cap`}
          </h3>
        </div>
        <span
          aria-hidden="true"
          style={{
            width: 10,
            height: 10,
            borderRadius: "50%",
            background: color,
            boxShadow: `0 0 0 4px ${color}22`,
            flexShrink: 0,
          }}
        />
      </div>

      <p style={{ ...subtitleStyle, marginTop: 10, fontSize: 14, color: palette.text }}>
        <strong>{formatCents(limits.spentTodayCents)}</strong>{" "}
        {limits.dailyCapCents === null
          ? "spent today · no cap configured"
          : `of ${formatCents(limits.dailyCapCents)} spent today`}
      </p>

      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.min(100, Math.max(0, percent))}
        aria-label="Daily spend against the group-wide cap"
        style={{
          marginTop: 10,
          height: 10,
          borderRadius: 999,
          background: "#222",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${width}%`,
            height: "100%",
            borderRadius: 999,
            background: color,
            transition: "width 320ms ease, background 320ms ease",
          }}
        />
      </div>

      <p style={{ margin: "10px 0 0", fontSize: 11.5, color: palette.faint }}>
        <span style={{ color }}>{toneLabel[tone]}</span> · green &lt; 80%, amber ≥ 80%, red once the
        cap is reached or the server lock is set.
        {capReached ? " Top-ups are blocked now." : ""}
      </p>
    </section>
  );
}
