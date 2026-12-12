/**
 * Module Federation 2.0 contracts for the remotes mounted by the shell.
 *
 * Each remote exposes `./Widget` from its `src/index.ts` as a named export.
 * T3/T4/T5 widen the widgets to the shared `ShellScope` prop contract, where
 * every field is optional; the shell passes the live session values. Failed
 * loads are caught by RemoteErrorBoundary rather than typed away here.
 */
declare module "mfe_loyalty/Widget" {
  import type { ComponentType } from "react";

  export const LoyaltyWidget: ComponentType<import("./shell/scope.js").ShellScope>;
}

declare module "mfe_shows/Widget" {
  import type { ComponentType } from "react";

  export const ShowsWidget: ComponentType<import("./shell/scope.js").ShellScope>;
}

declare module "mfe_limits/Widget" {
  import type { ComponentType } from "react";

  export const LimitsWidget: ComponentType<import("./shell/scope.js").ShellScope>;
}
