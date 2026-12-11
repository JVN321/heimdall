# ADR-0001 — Two thin shells over one Expo app

## Status
Accepted

## Context
Requirement 1 asks for Web, iOS and Android from a single codebase. Requirement 2
asks for Micro Frontends composed at runtime, with a BFF. Expo gives the best
single-codebase story for the three targets, but its web target is built by
Metro, which has no runtime share-scope negotiation. Module Federation needs a
browser bundler that can load remotes from a different origin at runtime.

We are one person, in a 32-hour window. Whatever we choose must be demoable
without a build-and-pray loop.

## Options
1. **One Expo app for all three targets** — literal single codebase, but MFEs
   degrade to lazy-loaded packages in the same bundle. Requirement 2 becomes a
   claim rather than a demonstration.
2. **Expo (native) + a separate React/Rspack web app, sharing `packages/ui`
   (react-native-web), `packages/domain` and `packages/contracts`** — two thin
   shells, one shared core. Real MF2 remotes on the web, real mini-apps on
   native via Re.Pack.
3. **Flutter + a separate React web app** — two languages, no shared code, and a
   much weaker answer to requirement 1.

## Decision
We will build **two thin shells over a shared core** (option 2). The determining
factor is that requirement 2 explicitly rewards *runtime composition across
deploy boundaries*, and option 1 cannot demonstrate that honestly. The shells
are kept to routing, bootstrap and platform APIs; every user-visible component
lives in `packages/ui` and every type in `packages/domain`, so the "single
codebase" claim stays true in substance.

## Consequences
- **Positive:** real MF2 remotes on web; the same remote contract loads as
  Re.Pack mini-apps on native; the web shell is an SPA, which makes the CDN and
  cache story in requirement 4 straightforward.
- **Negative:** two bootstraps to maintain, and a shared-component discipline
  that must be enforced (a rule in `dependency-cruiser` and `AGENTS.md`).
  Web-specific styling still needs a small adapter layer.
- **Revisit when:** Expo's web output gains MF2 support, or Metro adopts a
  federated runtime — at which point option 1 becomes viable and cheaper.
