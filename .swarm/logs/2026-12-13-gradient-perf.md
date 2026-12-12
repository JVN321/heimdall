# L-GRADIENT-PERF — GrainientPattern render budget

**Lane:** L-GRADIENT-PERF
**Worker:** DeepSeek V4.1 Flash (lane subagent)
**Date:** 2026-12-13 (IST)
**Scope:** `packages/ui/src/backgrounds/GrainientPattern.tsx` + this log. No commit.
**Goal:** keep the visual identical, cut CPU/GPU cost of the full-screen WebGL2 background.

## What changed

- **Render budget (biggest win).** Canvas backing store = `min(devicePixelRatio, 1.25) × 0.7`
  CSS pixels per axis, upscaled by CSS (`RENDER_SCALE = 0.7`, `MAX_DEVICE_PIXEL_RATIO = 1.25`).
  The field is low-frequency FBM, so the upscale is invisible; grain softens marginally.
- **Cadence.** rAF loop draws at most **30 fps** while interacting, **15 fps** after 4 s without
  pointer activity (`IDLE_FPS`, `IDLE_AFTER_MS`). Stops scheduling entirely on
  `document.hidden` or `IntersectionObserver` offscreen; resumes on visibility/intersection.
  Animation time advances by real `dt`, so drift speed is unchanged.
- **No per-frame layout read.** Backing size comes from `ResizeObserver.contentRect` (plus one
  initial measure) instead of `clientWidth/clientHeight` every frame. Viewport, resolution,
  palette, light-mode and grain uniforms are uploaded only when they change.
- **Pointer.** Listener attached only for `(pointer: fine)` (none on touch), easing/decay made
  frame-rate independent, and the shader skips `dot/exp` via a uniform branch while at rest.
- **Shader.** `sampleRamp` uses dynamic uniform-array indexing instead of a 4-iteration loop with
  per-iteration compare (same output, fewer ALU ops). **All 4 FBM octaves kept** — the 3-octave
  variant was measured and rejected (see below). 5 `fbm` calls/pixel unchanged.
- **API untouched:** `GRAINIENT_PALETTE`, `theme`, `grainAmount`, `className`, `style`, default
  export, CSS radial fallback, `alpha:false`/`antialias:false`/`low-power` context options.
- Prop changes (`theme`/`grainAmount`) now force a redraw, so static frames (reduced motion) also
  switch theme; previously that frame stayed stale.

## Measurement harness (temporary, not committed)

`/tmp/opencode/gradient-measure.mjs` — headless Chrome 159 + CDP:

- SwiftShader WebGL2 (`--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`);
  plain `--disable-gpu` headless has **no WebGL2** here, so it would silently measure the CSS fallback.
- Wraps `WebGL2RenderingContext.drawArrays` and `requestAnimationFrame` before app JS runs, after a
  service-worker settle + reload, then samples a fixed 5 s window.
- Sums `/proc/<pid>/stat` CPU ticks over the whole Chrome process tree (SwiftShader rasters on CPU,
  so this captures shader + compositor work end to end) and reads back the canvas backing size.
- `(pointer: fine)` is forced in headless (no pointing device) so the 30 fps active path is exercised.
- Renderer reported: `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)`.

Caveat: SwiftShader is a software rasterizer and the old build already self-throttled to ~12.5 fps at
1.3 MP. The optimized build spends the saving on more presented frames, so total CPU/s does not fall on
*this* renderer; per-frame CPU and shaded pixels do. On a real GPU (old build at 60 fps) the 30 fps /
15 fps caps additionally halve/quarter frame count.

## Before / after (measured, 5 s window)

| 1440×900 @DPR1 | before | after active | after idle |
| --- | --- | --- | --- |
| canvas backing | 1440×900 = 1.296 MP | 1008×630 = 0.635 MP (−51%) | same |
| frames / fps | 63 / 12.4 (uncapped, renderer-bound) | 132 / 25.9 (cap 30) | 77 / 15.0 |
| draw interval p50 | 80.7 ms | 37.9 ms | 66.7 ms |
| Chrome CPU (cores) | 8.24 | 8.68 | 5.35 |
| CPU per presented frame | 0.664 core·s | 0.336 core·s (−49%) | 0.356 core·s |
| shaded px/s | 16.1 MP/s | 16.4 MP/s | 9.5 MP/s |

| 390×844 @DPR3 | before | after active | after idle |
| --- | --- | --- | --- |
| canvas backing | 780×1688 = 1.317 MP | 341×739 = 0.252 MP (−81%) | same |
| frames / fps | 67 / 13.0 | 152 / 30.1 (cap) | 76 / 15.0 |
| draw interval p50 | 78.6 ms | 33.3 ms | 66.7 ms |
| Chrome CPU (cores) | 8.06 | 5.14 (−36%) | 2.56 (−68%) |
| CPU per presented frame | 0.621 core·s | 0.171 core·s (−72%) | 0.171 core·s |
| shaded px/s | 17.1 MP/s | 7.6 MP/s (−56%) | 3.8 MP/s (−78%) |

**Estimated shader work** — 82 `hash12`/pixel both before and after (5 fbm × 4 octaves × 4 hashes
+ 2 grain; `sampleRamp` loop removed separately):

| | hash12 / frame | at 60 fps (old) | at 30 fps (new) | at 15 fps (idle) |
| --- | --- | --- | --- | --- |
| 1440×900 | 106.3 M → 52.1 M (−51%) | 6.38 G/s | 1.56 G/s (−75.5%) | 0.78 G/s (−87.8%) |
| 390×844 | 108.0 M → 20.7 M (−81%) | 6.48 G/s | 0.62 G/s (−90.4%) | 0.31 G/s (−95.2%) |

## Visual regression check

- Controlled pair: `prefers-reduced-motion: reduce` renders one deterministic frame at `uTime = 0`.
  Diff over empty-background regions (2 phone + 4 desktop): mean RGB within **0.5/255**, MAD
  **1.02–1.18**, p99 **≤ 6/255** — the residual is the 0.7× upscale resampling. Palette, glow
  placement and grain amplitude unchanged; no banding.
- 3-octave trial (same resolution): MAD **5.71**, p99 **20**, bright-band mean red **−9%** due to the
  removed detail octave → **rejected**, 4 octaves kept.
- Screenshots (dark, SwiftShader-rendered):
  - `/tmp/opencode/gradient-before.png`, `/tmp/opencode/gradient-after.png` — 390×844 @2x
  - `/tmp/opencode/gradient-before-1440-live.png`, `gradient-after-1440-live.png` — 1440×900
  - `*-static.png` pairs — same viewports, reduced-motion frame used for the numeric diff
- Note: the phone login card layout changed in a parallel lane between the before/after captures
  (brand bar merged into the card); the desktop UI is identical. Background regions are unaffected.
- Theme redraw verified under reduced motion: toggle dark→light changed the background strip mean
  from `[110.9, 37.8, 14.9]` to `[252.7, 185.2, 122.5]` with no animation loop running.

## Gates (exact)

```
$ pnpm --filter @resort/ui typecheck
$ tsc -p tsconfig.json --noEmit                     exit 0

$ pnpm --filter @resort/ui lint
$ eslint src                                        exit 0

$ pnpm --filter @resort/ui test
 RUN  v5.1.2 /devdrive/github/projects/icthackathon/packages/ui
 Test Files  1 passed (1)
      Tests  14 passed (14)
   Start at  01:50:22
   Duration  197ms                                  exit 0
```

## Tradeoffs / notes

- Grain is generated on render pixels, so at 0.7 (desktop) / 0.875 (phone) device px per CSS px it is
  slightly coarser; static-frame diff shows ~1/255, invisible at `grainAmount = 0.018`.
- Idle is 15 fps, not a full pause, so the gradient keeps flowing; per idle frame the wave phase moves
  ~0.003 rad, well below perceptible stepping. Any pointer move restores 30 fps for 4 s.
- Touch devices no longer get the pointer parallax (listener skipped) — intended cost cut.
- No APK rebuild, no commit, no other source/doc files touched.
