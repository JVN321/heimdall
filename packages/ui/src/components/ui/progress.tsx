import { forwardRef } from "react";
import type { CSSProperties, HTMLAttributes } from "react";

import { cn } from "../../lib/utils.js";

export type ProgressTone = "orange" | "yellow" | "blue" | "red" | "green" | "ink";

const TONE_CLASS: Record<ProgressTone, string> = {
  orange: "hd-ui-progress-tone-orange",
  yellow: "hd-ui-progress-tone-orange",
  blue: "hd-ui-progress-tone-blue",
  red: "hd-ui-progress-tone-red",
  green: "hd-ui-progress-tone-green",
  ink: "hd-ui-progress-tone-ink",
};

export interface ProgressProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  /** 0..1; values outside the range are clamped. */
  value: number;
  tone?: ProgressTone;
  /** Bar height in px. */
  height?: number;
}

export const Progress = forwardRef<HTMLDivElement, ProgressProps>(
  ({ value, tone = "orange", height = 8, className, style, ...props }, ref) => {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
    const merged: CSSProperties = { height, ...style };
    return (
      <div
        ref={ref}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(clamped * 100)}
        className={cn("hd-ui-progress", TONE_CLASS[tone], className)}
        style={merged}
        {...props}
      >
        <div className="hd-ui-progress-fill" style={{ width: `${clamped * 100}%` }} />
      </div>
    );
  },
);
Progress.displayName = "Progress";
