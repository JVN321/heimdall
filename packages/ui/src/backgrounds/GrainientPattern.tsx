import { useEffect, useRef } from "react";
import type { CSSProperties } from "react";

import { cn } from "../lib/utils.js";

/**
 * Clean WebGL2 flowing gradient + procedural film-grain shader background
 * using the obsidian & vibrant orange palette (`#120f17`, `#2a0f0a`,
 * `#9a3412`, `#f97316`, `#fed7aa`). No grid, dots, or wave mesh overlay.
 *
 * The field is intentionally low-frequency, so it is shaded at a fraction of
 * the CSS resolution and upscaled by the compositor. That keeps the gradient
 * visually identical while cutting fragment work by more than half.
 */

export const GRAINIENT_PALETTE = ["#120f17", "#2a0f0a", "#9a3412", "#f97316", "#fed7aa"] as const;
const LIGHT_PALETTE = ["#faf8f5", "#fed7aa", "#fb923c", "#f97316", "#fff7ed"] as const;

/** Internal render resolution as a fraction of CSS pixels (upscaled by CSS). */
const RENDER_SCALE = 0.7;
/** Cap the backing-store density; retina phones gain nothing from DPR 2+ here. */
const MAX_DEVICE_PIXEL_RATIO = 1.25;
/** Animation cadence while the user is interacting; the gradient drifts slowly. */
const ACTIVE_FPS = 30;
/** Reduced cadence after a few idle seconds — still flowing, half the frames. */
const IDLE_FPS = 15;
const IDLE_AFTER_MS = 4000;

const VERTEX_SHADER = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform float uTime;
uniform vec2 uResolution;
uniform vec2 uPointer;
uniform float uPointerStrength;
uniform vec3 uPalette[5];
uniform float uGrain;
uniform float uLightMode;

in vec2 vUv;
out vec4 outColor;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float value = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    value += amp * valueNoise(p);
    p = rot * p * 1.95;
    amp *= 0.5;
  }
  return value;
}

vec3 sampleRamp(float t) {
  float x = clamp(t, 0.0, 1.0) * 4.0;
  int idx = int(min(floor(x), 3.0));
  float f = smoothstep(0.0, 1.0, x - float(idx));
  return mix(uPalette[idx], uPalette[idx + 1], f);
}

void main() {
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 uv = (vUv - 0.5) * vec2(aspect, 1.0);

  // Subtle pointer swirl/pull in UV space. The branch is uniform across the
  // draw, so the exp/dot work is skipped whenever the pointer is at rest.
  if (uPointerStrength > 0.001) {
    vec2 pointer = (uPointer - 0.5) * vec2(aspect, 1.0);
    vec2 delta = uv - pointer;
    float dist2 = dot(delta, delta);
    uv -= delta * (uPointerStrength * 0.12 * exp(-dist2 * 3.0));
  }

  float t = uTime * 0.085;
  vec2 q = vec2(
    fbm(uv * 1.15 + vec2(t, t * 0.6)),
    fbm(uv * 1.15 + vec2(3.7 - t * 0.5, 1.9 + t * 0.45))
  );
  vec2 r = vec2(
    fbm(uv * 1.5 + 1.4 * q + vec2(1.7, 9.2) - t * 0.3),
    fbm(uv * 1.5 + 1.4 * q + vec2(8.3, 2.8) + t * 0.28)
  );
  float field = fbm(uv * 1.1 + 1.25 * r);

  // Balanced full-page flow ribbons spanning left, center, top and bottom
  float waveA = 0.5 + 0.5 * sin(uv.x * 1.45 - uv.y * 1.15 + field * 4.2 + t * 0.5);
  float waveB = 0.5 + 0.5 * cos(uv.y * 1.35 + uv.x * 0.95 - r.x * 3.1 - t * 0.4);
  float combined = clamp(field * 0.58 + waveA * 0.24 + waveB * 0.18, 0.0, 1.0);

  // Broad soft perimeter + center ambient wash so every region has depth
  float spreadMask = smoothstep(0.18, 0.88, combined);

  // Keep dark mode peak luminosity restrained so white dashboard copy stays crisp
  float rampPos = uLightMode > 0.5 ? spreadMask * 0.52 : spreadMask * 0.58;
  vec3 base = sampleRamp(rampPos);

  // Fine dynamic film grain, deliberately slow and low-amplitude
  float g1 = hash12(gl_FragCoord.xy + fract(uTime * 4.1) * 193.0);
  float g2 = hash12(gl_FragCoord.xy * 0.75 - fract(uTime * 2.7) * 127.0);
  float grain = (g1 + g2 - 1.0) * uGrain * 0.55;

  vec3 col = clamp(base + grain, 0.0, 1.0);
  outColor = vec4(col, 1.0);
}`;

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const r = Number.parseInt(clean.slice(0, 2), 16) / 255;
  const g = Number.parseInt(clean.slice(2, 4), 16) / 255;
  const b = Number.parseInt(clean.slice(4, 6), 16) / 255;
  return [
    Number.isFinite(r) ? r : 0,
    Number.isFinite(g) ? g : 0,
    Number.isFinite(b) ? b : 0,
  ];
}

function createProgram(gl: WebGL2RenderingContext): WebGLProgram | null {
  const compile = (type: number, src: string): WebGLShader | null => {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  };

  const vert = compile(gl.VERTEX_SHADER, VERTEX_SHADER);
  const frag = compile(gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
  const program = gl.createProgram();
  if (!vert || !frag || !program) {
    if (vert) gl.deleteShader(vert);
    if (frag) gl.deleteShader(frag);
    if (program) gl.deleteProgram(program);
    return null;
  }

  gl.attachShader(program, vert);
  gl.attachShader(program, frag);
  gl.linkProgram(program);
  gl.deleteShader(vert);
  gl.deleteShader(frag);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

export interface GrainientPatternProps {
  /** Obsidian (`#120f17`) by default; warm alabaster (`#faf8f5`) when `"light"`. */
  theme?: "dark" | "light";
  /** Grain intensity (0..0.15). Defaults to `0.018`. */
  grainAmount?: number;
  className?: string;
  style?: CSSProperties;
}

export function GrainientPattern({
  theme = "dark",
  grainAmount = 0.018,
  className,
  style,
}: GrainientPatternProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const modeRef = useRef(theme);
  const grainRef = useRef(grainAmount);
  const redrawRef = useRef<(() => void) | null>(null);
  modeRef.current = theme;
  grainRef.current = grainAmount;

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas || typeof window === "undefined") return;

    let gl: WebGL2RenderingContext | null = null;
    try {
      gl = canvas.getContext("webgl2", {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: "low-power",
      });
    } catch {
      gl = null;
    }
    if (!gl) return;

    const program = createProgram(gl);
    if (!program) return;

    const vao = gl.createVertexArray();
    const uTime = gl.getUniformLocation(program, "uTime");
    const uResolution = gl.getUniformLocation(program, "uResolution");
    const uPointer = gl.getUniformLocation(program, "uPointer");
    const uPointerStrength = gl.getUniformLocation(program, "uPointerStrength");
    const uPalette = gl.getUniformLocation(program, "uPalette");
    const uGrain = gl.getUniformLocation(program, "uGrain");
    const uLightMode = gl.getUniformLocation(program, "uLightMode");

    const prefersReduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const darkFlat = new Float32Array(GRAINIENT_PALETTE.flatMap(hexToRgb));
    const lightFlat = new Float32Array(LIGHT_PALETTE.flatMap(hexToRgb));

    let raf = 0;
    let time = 0;
    let lastFrameMs = 0;
    let lastInteractionMs = performance.now();
    let px = 0.5;
    let py = 0.5;
    let tx = 0.5;
    let ty = 0.5;
    let pointerActive = 0;
    let drawW = 0;
    let drawH = 0;
    let syncW = 0;
    let syncH = 0;
    let syncedLight: boolean | null = null;
    let syncedGrain = Number.NaN;
    let visible = true;

    // Backing store only: no layout read on every frame, and the CSS size keeps
    // the canvas full-bleed while the compositor upscales the smaller buffer.
    const measure = (width?: number, height?: number): void => {
      const cssW = Math.max(1, width ?? container.clientWidth);
      const cssH = Math.max(1, height ?? container.clientHeight);
      const scale = Math.min(window.devicePixelRatio || 1, MAX_DEVICE_PIXEL_RATIO) * RENDER_SCALE;
      const w = Math.max(1, Math.round(cssW * scale));
      const h = Math.max(1, Math.round(cssH * scale));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      drawW = canvas.width;
      drawH = canvas.height;
    };

    const draw = (): void => {
      if (!gl || drawW === 0 || drawH === 0) return;
      gl.useProgram(program);
      gl.bindVertexArray(vao);
      if (drawW !== syncW || drawH !== syncH) {
        gl.viewport(0, 0, drawW, drawH);
        gl.uniform2f(uResolution, drawW, drawH);
        syncW = drawW;
        syncH = drawH;
      }
      const isLight = modeRef.current === "light";
      if (isLight !== syncedLight) {
        gl.uniform3fv(uPalette, isLight ? lightFlat : darkFlat);
        gl.uniform1f(uLightMode, isLight ? 1 : 0);
        syncedLight = isLight;
      }
      const grain = grainRef.current;
      if (grain !== syncedGrain) {
        gl.uniform1f(uGrain, grain);
        syncedGrain = grain;
      }
      gl.uniform1f(uTime, time);
      gl.uniform2f(uPointer, px, 1 - py);
      gl.uniform1f(uPointerStrength, pointerActive);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const tick = (now: number): void => {
      raf = 0;
      if (document.hidden || !visible) return;
      const idle = now - lastInteractionMs > IDLE_AFTER_MS;
      const interval = 1000 / (idle ? IDLE_FPS : ACTIVE_FPS);
      if (lastFrameMs && now - lastFrameMs < interval - 1) {
        raf = requestAnimationFrame(tick);
        return;
      }
      const dt = lastFrameMs
        ? Math.min(0.1, Math.max(0.001, (now - lastFrameMs) / 1000))
        : 1 / ACTIVE_FPS;
      lastFrameMs = now;
      time += dt;
      // Frame-rate independent equivalents of the old 60fps constants.
      const ease = 1 - Math.exp(-dt * 5);
      px += (tx - px) * ease;
      py += (ty - py) * ease;
      pointerActive *= Math.exp(-dt * 2.45);
      draw();
      raf = requestAnimationFrame(tick);
    };

    const ensureLoop = (): void => {
      if (prefersReduced || document.hidden || !visible) return;
      if (!raf) {
        lastFrameMs = 0;
        raf = requestAnimationFrame(tick);
      }
    };

    const onPointerMove = (event: PointerEvent): void => {
      tx = event.clientX / Math.max(1, window.innerWidth);
      ty = event.clientY / Math.max(1, window.innerHeight);
      pointerActive = Math.min(1, pointerActive + 0.12);
      lastInteractionMs = performance.now();
      ensureLoop();
    };

    const onVisibility = (): void => {
      if (document.hidden) return;
      lastInteractionMs = performance.now();
      ensureLoop();
    };

    const ro =
      typeof ResizeObserver === "function"
        ? new ResizeObserver((entries) => {
            const rect = entries[0]?.contentRect;
            measure(rect?.width, rect?.height);
            draw();
          })
        : null;
    ro?.observe(container);

    let io: IntersectionObserver | null = null;
    if (typeof IntersectionObserver === "function") {
      io = new IntersectionObserver((entries) => {
        const entry = entries[entries.length - 1];
        visible = entry ? entry.isIntersecting : true;
        if (visible) {
          lastFrameMs = 0;
          ensureLoop();
        }
      });
      io.observe(container);
    }

    // Pointer parallax is a desktop nicety; touch devices get no listener at all.
    const finePointer =
      typeof window.matchMedia !== "function" || window.matchMedia("(pointer: fine)").matches;
    if (finePointer) window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);

    redrawRef.current = (): void => {
      measure();
      draw();
    };

    measure();
    draw();
    if (!prefersReduced && !document.hidden) {
      raf = requestAnimationFrame(tick);
    }

    return () => {
      if (raf) cancelAnimationFrame(raf);
      ro?.disconnect();
      io?.disconnect();
      if (finePointer) window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("visibilitychange", onVisibility);
      redrawRef.current = null;
      gl.deleteVertexArray(vao);
      gl.deleteProgram(program);
    };
  }, []);

  // Redraw on prop changes so theme/grain also update for static frames.
  useEffect(() => {
    redrawRef.current?.();
  }, [theme, grainAmount]);

  const fallbackBackground =
    theme === "light"
      ? "radial-gradient(120% 90% at 85% 12%, rgba(249, 115, 22, 0.16), transparent 58%), radial-gradient(90% 80% at 15% 85%, rgba(254, 215, 170, 0.35), transparent 60%), #faf8f5"
      : "radial-gradient(120% 90% at 82% 14%, rgba(249, 115, 22, 0.24), transparent 56%), radial-gradient(100% 85% at 18% 82%, rgba(154, 52, 18, 0.28), transparent 58%), #120f17";

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={cn("hd-grainient", theme === "light" && "hd-grainient--light", className)}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 0,
        overflow: "hidden",
        pointerEvents: "none",
        background: fallbackBackground,
        ...style,
      }}
    >
      <canvas
        ref={canvasRef}
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          display: "block",
          pointerEvents: "none",
        }}
      />
    </div>
  );
}
