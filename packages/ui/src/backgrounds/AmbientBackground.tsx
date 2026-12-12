import type { CSSProperties } from "react";

import { cn } from "../lib/utils.js";

/**
 * The ambient surface — layered CSS gradients over obsidian with deep ember
 * washes, plus one very slow `@keyframes` drift on a pseudo-element.
 *
 * This replaced the WebGL `GrainientPattern`: no canvas, no requestAnimationFrame,
 * no per-frame JavaScript, and no grain flicker. The drift animates only
 * `transform`/`opacity` (compositor work) and is disabled under
 * `prefers-reduced-motion`. The rules live in `themeCss`, so every federated
 * remote that mounts `DesignStyles` gets identical output.
 */
export interface AmbientBackgroundProps {
  /** Obsidian by default; warm alabaster when `"light"`. */
  theme?: "dark" | "light";
  className?: string;
  style?: CSSProperties;
}

export function AmbientBackground({ theme = "dark", className, style }: AmbientBackgroundProps) {
  return (
    <div
      aria-hidden="true"
      className={cn("hd-ambient", theme === "light" && "hd-ambient--light", className)}
      style={{ backgroundColor: theme === "light" ? "#FAF8F5" : "#08080A", ...style }}
    />
  );
}

/** Kept for non-DOM consumers (slides, favicon); not used by the background. */
export const GRAINIENT_PALETTE = ["#08080a", "#2a0f0a", "#9a3412", "#f97316", "#fed7aa"] as const;
