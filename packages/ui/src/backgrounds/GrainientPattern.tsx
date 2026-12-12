import { useEffect, useRef } from "react";
import type { CSSProperties } from "react";

import { cn } from "../lib/utils.js";

/**
 * GrainientPattern — obsidian + orange ambient background, inspired by React
 * Bits "Grainient" and the flat geometric surface of "Pattern Waves" (without
 * the wave displacement).
 *
 * Layer 1: smooth drifting mesh gradient (Grainient default palette) with a
 * subtle procedural film-grain overlay (~0.06).
 * Layer 2: flat halftone dot/plus matrix, tinted by the orange/white glow,
 * with subtle cursor-reactive ambient illumination.
 *
 * Renders `position: fixed; inset: 0; pointer-events: none; z-index: 0`,
 * pauses when the tab is hidden, and collapses to a static crisp frame under
 * `prefers-reduced-motion`.
 */

/** Grainient default palette — kept verbatim as the drift mesh colors. */
export const GRAINIENT_PALETTE = ["#120f17", "#2a0f0a", "#9a3412", "#f97316", "#fed7aa"] as const;

/** Static tile of fractal noise; rendered once and repeated (GPU-friendly). */
const NOISE_TILE =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160">' +
      '<filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch"/>' +
      '<feColorMatrix type="saturate" values="0"/></filter>' +
      '<rect width="160" height="160" filter="url(#n)" opacity="0.55"/>' +
      "</svg>",
  );

const GRAINIENT_CSS = `
.hd-grainient {
  position: fixed;
  inset: 0;
  z-index: 0;
  overflow: hidden;
  pointer-events: none;
  background: ${GRAINIENT_PALETTE[0]};
}
.hd-grainient--light { background: #faf8f5; }
.hd-grainient__mesh { position: absolute; inset: -22%; filter: blur(72px) saturate(130%); }
.hd-grainient__blob { position: absolute; border-radius: 50%; opacity: 0.5; will-change: transform; }
.hd-grainient__blob--a {
  width: 62vmax; height: 62vmax; left: -18%; top: -22%;
  background: radial-gradient(circle at 32% 32%, rgba(154, 52, 18, 0.85), rgba(154, 52, 18, 0) 68%);
  animation: hd-grainient-drift-a 34s ease-in-out infinite alternate;
}
.hd-grainient__blob--b {
  width: 58vmax; height: 58vmax; right: -20%; top: 4%;
  background: radial-gradient(circle at 60% 40%, rgba(249, 115, 22, 0.7), rgba(249, 115, 22, 0) 66%);
  animation: hd-grainient-drift-b 42s ease-in-out infinite alternate;
}
.hd-grainient__blob--c {
  width: 54vmax; height: 54vmax; left: 12%; bottom: -30%;
  background: radial-gradient(circle at 50% 30%, rgba(42, 15, 10, 0.9), rgba(42, 15, 10, 0) 70%);
  animation: hd-grainient-drift-c 38s ease-in-out infinite alternate;
}
.hd-grainient--light .hd-grainient__blob { opacity: 0.34; }
.hd-grainient--light .hd-grainient__blob--a {
  background: radial-gradient(circle at 32% 32%, rgba(249, 115, 22, 0.55), rgba(249, 115, 22, 0) 68%);
}
.hd-grainient--light .hd-grainient__blob--b {
  background: radial-gradient(circle at 60% 40%, rgba(254, 215, 170, 0.8), rgba(254, 215, 170, 0) 66%);
}
.hd-grainient--light .hd-grainient__blob--c {
  background: radial-gradient(circle at 50% 30%, rgba(154, 52, 18, 0.35), rgba(154, 52, 18, 0) 70%);
}
.hd-grainient__grain {
  position: absolute; inset: 0;
  opacity: 0.06;
  background-image: url("${NOISE_TILE}");
  background-size: 160px 160px;
}
.hd-grainient__dots {
  position: absolute; inset: 0;
  background-image:
    radial-gradient(circle at center, rgba(254, 215, 170, 0.16) 1px, transparent 1.6px),
    linear-gradient(to right, transparent calc(50% - 0.5px), rgba(254, 215, 170, 0.14) calc(50% - 0.5px), rgba(254, 215, 170, 0.14) calc(50% + 0.5px), transparent calc(50% + 0.5px)),
    linear-gradient(to bottom, transparent calc(50% - 3.5px), rgba(254, 215, 170, 0.14) calc(50% - 3.5px), rgba(254, 215, 170, 0.14) calc(50% + 3.5px), transparent calc(50% + 3.5px));
  background-size: 26px 26px, 26px 26px, 26px 26px;
}
.hd-grainient--light .hd-grainient__dots {
  background-image:
    radial-gradient(circle at center, rgba(154, 52, 18, 0.12) 1px, transparent 1.6px),
    linear-gradient(to right, transparent calc(50% - 0.5px), rgba(154, 52, 18, 0.10) calc(50% - 0.5px), rgba(154, 52, 18, 0.10) calc(50% + 0.5px), transparent calc(50% + 0.5px)),
    linear-gradient(to bottom, transparent calc(50% - 3.5px), rgba(154, 52, 18, 0.10) calc(50% - 3.5px), rgba(154, 52, 18, 0.10) calc(50% + 3.5px), transparent calc(50% + 3.5px));
  background-size: 26px 26px, 26px 26px, 26px 26px;
}
.hd-grainient__glow {
  position: absolute; left: 0; top: 0;
  width: 480px; height: 480px; margin: -240px 0 0 -240px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(249, 115, 22, 0.20), rgba(249, 115, 22, 0) 62%);
  transform: translate3d(-600px, -600px, 0);
  will-change: transform;
  mix-blend-mode: screen;
}
.hd-grainient--light .hd-grainient__glow {
  background: radial-gradient(circle, rgba(234, 88, 12, 0.16), rgba(234, 88, 12, 0) 62%);
  mix-blend-mode: multiply;
}
.hd-grainient--paused .hd-grainient__blob { animation-play-state: paused; }
@keyframes hd-grainient-drift-a {
  from { transform: translate3d(0, 0, 0) scale(1); }
  to { transform: translate3d(8vw, 6vh, 0) scale(1.08); }
}
@keyframes hd-grainient-drift-b {
  from { transform: translate3d(0, 0, 0) scale(1.05); }
  to { transform: translate3d(-7vw, 5vh, 0) scale(0.96); }
}
@keyframes hd-grainient-drift-c {
  from { transform: translate3d(0, 0, 0) scale(0.98); }
  to { transform: translate3d(5vw, -7vh, 0) scale(1.1); }
}
@media (prefers-reduced-motion: reduce) {
  .hd-grainient__blob { animation: none; }
  .hd-grainient__glow { display: none; }
}
`;

export interface GrainientPatternProps {
  /** Obsidian (`#120f17`) by default; alabaster (`#faf8f5`) with warm orange mist. */
  theme?: "dark" | "light";
  className?: string;
  style?: CSSProperties;
}

export function GrainientPattern({ theme = "dark", className, style }: GrainientPatternProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const glowRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const root = rootRef.current;
    const glow = glowRef.current;
    if (!root || !glow || typeof window === "undefined") return;

    const prefersReduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let targetX = -600;
    let targetY = -600;
    let currentX = targetX;
    let currentY = targetY;
    let raf = 0;
    let running = !document.hidden && !prefersReduced;

    const tick = (): void => {
      raf = 0;
      currentX += (targetX - currentX) * 0.08;
      currentY += (targetY - currentY) * 0.08;
      glow.style.transform = `translate3d(${currentX.toFixed(1)}px, ${currentY.toFixed(1)}px, 0)`;
      if (running) raf = requestAnimationFrame(tick);
    };

    const onPointerMove = (event: PointerEvent): void => {
      targetX = event.clientX;
      targetY = event.clientY;
      if (!running && !prefersReduced && !document.hidden) {
        running = true;
        tick();
      }
    };

    const onVisibilityChange = (): void => {
      const hidden = document.hidden;
      root.classList.toggle("hd-grainient--paused", hidden);
      running = !hidden && !prefersReduced;
      if (running) tick();
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityChange);
    root.classList.toggle("hd-grainient--paused", document.hidden);
    if (running) raf = requestAnimationFrame(tick);

    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      className={cn("hd-grainient", theme === "light" && "hd-grainient--light", className)}
      style={style}
    >
      <div className="hd-grainient__mesh">
        <div className="hd-grainient__blob hd-grainient__blob--a" />
        <div className="hd-grainient__blob hd-grainient__blob--b" />
        <div className="hd-grainient__blob hd-grainient__blob--c" />
      </div>
      <div className="hd-grainient__grain" />
      <div className="hd-grainient__dots" />
      <div ref={glowRef} className="hd-grainient__glow" />
      <style>{GRAINIENT_CSS}</style>
    </div>
  );
}
