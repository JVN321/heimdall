import { DesignStyles } from "@resort/ui";

import { LIMITS_CSS } from "../theme.js";

/** Injects the shared token CSS plus the limits-only focus rules. */
export function LimitsStyles() {
  return (
    <>
      <DesignStyles />
      <style>{LIMITS_CSS}</style>
    </>
  );
}
