import type { CSSProperties } from "react";

import { cn } from "../lib/utils.js";

/**
 * The ambient surface — Vice Noir: a flat solid page fill (night abyss, or
 * cream "Vice Daylight" when `"light"`). No gradient, no canvas, no drift.
 * The rule lives in `themeCss`, so every federated remote that mounts
 * `DesignStyles` gets identical output.
 */
export interface AmbientBackgroundProps {
  /** Vice Noir by default; cream "Vice Daylight" when `"light"`. */
  theme?: "dark" | "light";
  className?: string;
  style?: CSSProperties;
}

export function AmbientBackground({ theme = "dark", className, style }: AmbientBackgroundProps) {
  return (
    <div
      aria-hidden="true"
      className={cn("hd-ambient", className)}
      style={{ backgroundColor: theme === "light" ? "#FFF7EE" : "#0C0D1B", ...style }}
    />
  );
}

/** Kept for non-DOM consumers (slides, favicon); not used by the background. */
export const GRAINIENT_PALETTE = ["#0c0d1b", "#1f1f38", "#813dbb", "#cc46a0", "#ffa948"] as const;
