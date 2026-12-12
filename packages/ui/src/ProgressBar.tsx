import { color } from "./tokens.js";

export type BarTone = "blue" | "yellow" | "red" | "green" | "ink";

export function ProgressBar({
  value,
  tone = "blue",
  height = 8,
  label,
  valueText,
}: {
  /** 0..1; values outside the range are clamped. */
  value: number;
  tone?: BarTone;
  height?: number;
  label?: string;
  valueText?: string;
}) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  const toneColor =
    tone === "ink"
      ? color.ink900
      : tone === "yellow"
        ? color.yellow
        : tone === "red"
          ? color.red
          : tone === "green"
            ? color.green
            : color.blue;

  return (
    <div style={{ display: "grid", gap: 6 }}>
      {label || valueText ? (
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "baseline",
            gap: 8,
            fontSize: 12,
            color: color.ink600,
          }}
        >
          {label ? <span>{label}</span> : <span />}
          {valueText ? (
            <span className="hd-tabular" style={{ fontWeight: 700, color: color.ink900 }}>
              {valueText}
            </span>
          ) : null}
        </div>
      ) : null}
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(clamped * 100)}
        aria-label={label}
        style={{
          height,
          border: `1px solid ${color.lineSoft}`,
          borderRadius: 999,
          background: "var(--hd-glass)",
          overflow: "hidden",
          boxShadow: "inset 0 1px 2px rgba(0,0,0,0.35)",
        }}
      >
        <div
          style={{
            width: `${clamped * 100}%`,
            height: "100%",
            borderRadius: 999,
            background:
              tone === "yellow"
                ? "linear-gradient(90deg, var(--hd-gold-bright), var(--hd-yellow))"
                : toneColor,
            boxShadow: `0 0 14px ${toneColor}`,
            transition: "width 260ms cubic-bezier(0.2, 0, 0, 1)",
          }}
        />
      </div>
    </div>
  );
}
