# ADR-0002 — shadcn/ui Standardization & React Bits Backgrounds

## Status
Accepted (2026-12-12)

## Context
Heimdall serves four distinct user roles (`GUEST`, `STAFF`, `PROPERTY_ADMIN`, `GROUP_ADMIN`) across a host shell and three Rspack Module Federation 2.0 remotes plus Capacitor Android. We need a unified, production-grade dark-first UI with white and orange accents, frosted glass surfaces, a clean React Bits-inspired WebGL2 grain-gradient shader background, and standardized shadcn/ui component APIs across all four bundles without introducing PostCSS/Tailwind loader conflicts across MF2 builds.

## Options
1. **Tailwind CSS v4 PostCSS across all 4 Rspack configs** — standard utility generation, but introduces CSS ordering and duplicate stylesheet risks across 4 independent MF2 bundles.
2. **shadcn/ui component architecture (`cn` + `cva` + CSS custom properties) in `packages/ui`** — adopts `clsx`, `tailwind-merge`, and `class-variance-authority` with shadcn semantic CSS variables (`--background`, `--foreground`, `--primary`, `--card`, `--border`, `--ring`) injected once by `DesignStyles`, plus standard `Button`, `Card`, `Badge`, `Input`, `Label`, `Select`, `Tabs`, `Dialog`/`Sheet`, `Progress`, `Separator`, `Alert`, and `Table` components.
3. **Ad-hoc inline styles per MFE** — zero new deps, but causes visual drift between shell and remotes.

## Decision
We will adopt **Option 2**: standardize all UI primitives in `packages/ui` around shadcn/ui's `cn()` + `cva()` variant contracts and semantic CSS tokens, paired with a zero-dependency WebGL2 `GrainientPattern` shader background (`#120f17`, `#2a0f0a`, `#9a3412`, `#f97316`, `#fed7aa`) with CSS radial fallback and no grid mesh overlay. Grain is intentionally restrained (`0.018`, slow, low-amplitude) so it never competes with copy.

## Consequences
- **Positive:** One consistent shadcn/ui API across `web-shell` and all three MFEs; zero PostCSS/MF2 build clashes; full dark obsidian + white/orange frosted glass aesthetic with minimal bundle overhead; centred modals and viewport-filling mobile layouts are part of the contract.
- **Negative:** `packages/ui` owns the CSS class rules for shadcn primitives instead of scanning utility classes with Tailwind CLI.
- **Revisit when:** All MFEs move to a unified Vite/Tailwind build pipeline or a design-system package split is required.
