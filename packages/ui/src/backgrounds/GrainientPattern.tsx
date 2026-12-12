import { useEffect, useRef } from "react";
import type { CSSProperties } from "react";

import { cn } from "../lib/utils.js";

/**
 * Clean WebGL2 flowing gradient + procedural film-grain shader background
 * using the obsidian & vibrant orange palette (`#120f17`, `#2a0f0a`,
 * `#9a3412`, `#f97316`, `#fed7aa`). No grid, dots, or wave mesh overlay.
 */

export const GRAINIENT_PALETTE = ["#120f17", "#2a0f0a", "#9a3412", "#f97316", "#fed7aa"] as const;
const LIGHT_PALETTE = ["#faf8f5", "#fed7aa", "#fb923c", "#f97316", "#fff7ed"] as const;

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
  vec3 c0 = uPalette[0];
  vec3 c1 = uPalette[1];
  for (int i = 0; i < 4; i++) {
    if (i == idx) {
      c0 = uPalette[i];
      c1 = uPalette[i + 1];
    }
  }
  return mix(c0, c1, f);
}

void main() {
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 uv = (vUv - 0.5) * vec2(aspect, 1.0);
  vec2 pointer = (uPointer - 0.5) * vec2(aspect, 1.0);

  // Subtle pointer swirl/pull in UV space
  vec2 delta = uv - pointer;
  float dist2 = dot(delta, delta);
  uv -= delta * (uPointerStrength * 0.12 * exp(-dist2 * 3.0));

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

  // Fine dynamic film grain
  float g1 = hash12(gl_FragCoord.xy + fract(uTime * 17.3) * 193.0);
  float g2 = hash12(gl_FragCoord.xy * 0.75 - fract(uTime * 11.7) * 127.0);
  float grain = (g1 + g2 - 1.0) * uGrain;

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
  /** Grain intensity (0..0.15). Defaults to `0.045`. */
  grainAmount?: number;
  className?: string;
  style?: CSSProperties;
}

export function GrainientPattern({
  theme = "dark",
  grainAmount = 0.045,
  className,
  style,
}: GrainientPatternProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const modeRef = useRef(theme);
  const grainRef = useRef(grainAmount);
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
    let last = 0;
    let px = 0.5;
    let py = 0.5;
    let tx = 0.5;
    let ty = 0.5;
    let pointerActive = 0;

    const syncSize = (): void => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.floor(container.clientWidth * dpr));
      const h = Math.max(1, Math.floor(container.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };

    const draw = (): void => {
      if (!gl) return;
      syncSize();
      const isLight = modeRef.current === "light";
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(program);
      gl.bindVertexArray(vao);
      gl.uniform1f(uTime, time);
      gl.uniform2f(uResolution, canvas.width, canvas.height);
      gl.uniform2f(uPointer, px, 1 - py);
      gl.uniform1f(uPointerStrength, pointerActive);
      gl.uniform3fv(uPalette, isLight ? lightFlat : darkFlat);
      gl.uniform1f(uGrain, grainRef.current);
      gl.uniform1f(uLightMode, isLight ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const tick = (now: number): void => {
      raf = 0;
      if (document.hidden) return;
      const dt = last ? Math.min(0.05, Math.max(0.001, (now - last) / 1000)) : 1 / 60;
      last = now;
      if (!prefersReduced) time += dt;
      px += (tx - px) * 0.08;
      py += (ty - py) * 0.08;
      pointerActive *= 0.96;
      draw();
      if (!prefersReduced) raf = requestAnimationFrame(tick);
    };

    const onPointerMove = (event: PointerEvent): void => {
      tx = event.clientX / Math.max(1, window.innerWidth);
      ty = event.clientY / Math.max(1, window.innerHeight);
      pointerActive = Math.min(1, pointerActive + 0.12);
    };

    const onVisibility = (): void => {
      last = 0;
      if (!document.hidden && !prefersReduced && !raf) {
        raf = requestAnimationFrame(tick);
      }
    };

    const ro =
      typeof ResizeObserver === "function"
        ? new ResizeObserver(() => {
            draw();
          })
        : null;
    ro?.observe(container);

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);

    draw();
    if (!prefersReduced && !document.hidden) {
      raf = requestAnimationFrame(tick);
    }

    return () => {
      if (raf) cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("visibilitychange", onVisibility);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(program);
    };
  }, []);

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
