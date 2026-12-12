import { color } from "./tokens.js";
import { Progress, type ProgressTone } from "./components/ui/progress.js";

export type BarTone = "blue" | "yellow" | "red" | "green" | "ink";

/** Legacy tones onto the shadcn `Progress` — `yellow` is the orange accent. */
const BAR_TONE: Record<BarTone, ProgressTone> = {
  blue: "blue",
  yellow: "orange",
  red: "red",
  green: "green",
  ink: "ink",
};

/**
 * Legacy `ProgressBar` — the shadcn `Progress` bar plus the label/value row.
 * Kept API-identical so existing screens compile until Wave 3 migrates them.
 */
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
      <Progress value={value} tone={BAR_TONE[tone]} height={height} aria-label={label} />
    </div>
  );
}
