import type { CSSProperties } from "react";

import { AmbientBackground } from "./AmbientBackground.js";

export { GRAINIENT_PALETTE } from "./AmbientBackground.js";

/**
 * @deprecated Use `AmbientBackground`. Props are kept for compatibility while
 * lanes migrate; the WebGL canvas/rAF implementation is gone.
 */
export interface GrainientPatternProps {
  /** Obsidian by default; warm alabaster when `"light"`. */
  theme?: "dark" | "light";
  /** Accepted for backwards compatibility and intentionally inert — no grain. */
  grainAmount?: number;
  className?: string;
  style?: CSSProperties;
}

export function GrainientPattern({ theme, className, style }: GrainientPatternProps) {
  return <AmbientBackground theme={theme} className={className} style={style} />;
}
