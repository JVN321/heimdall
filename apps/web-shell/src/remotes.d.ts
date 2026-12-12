/**
 * Module Federation 2.0 contracts for the remotes mounted by the shell.
 *
 * Each remote exposes `./Widget` from its `src/index.ts` as a named export; the
 * remote lanes (T3/T4/T5) own those signatures, so the host keeps props as an
 * open bag instead of freezing a shape it does not control. Failed loads are
 * caught by RemoteErrorBoundary rather than typed away here.
 */
declare module "mfe_loyalty/Widget" {
  import type { ComponentType } from "react";

  export const LoyaltyWidget: ComponentType<Record<string, unknown>>;
}

declare module "mfe_shows/Widget" {
  import type { ComponentType } from "react";

  export const ShowsWidget: ComponentType<Record<string, unknown>>;
}

declare module "mfe_limits/Widget" {
  import type { ComponentType } from "react";

  export const LimitsWidget: ComponentType<Record<string, unknown>>;
}
