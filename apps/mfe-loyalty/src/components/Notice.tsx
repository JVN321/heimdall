import type { ReactNode } from "react";

import { Icon } from "@resort/ui";
import type { IconName } from "@resort/ui";

import { color, font, space } from "../theme.js";

export type NoticeTone = "success" | "error" | "warning";

const BAR: Record<NoticeTone, string> = {
  success: color.green,
  error: color.red,
  warning: color.yellow,
};

/** A wash over the glass, never a flat opaque fill (docs/16 §3). */
const WASH: Record<NoticeTone, string> = {
  success: color.greenWash,
  error: color.redWash,
  warning: color.yellowWash,
};

const ICON: Record<NoticeTone, IconName> = {
  success: "check",
  error: "lock",
  warning: "spark",
};

/**
 * A semantic bar, a tinted glass wash and a sentence — never a full-colour
 * error fill. `live` is set for mutation feedback only.
 */
export function Notice({
  tone,
  children,
  live = false,
}: {
  tone: NoticeTone;
  children: ReactNode;
  live?: boolean;
}) {
  return (
    <p
      role={live ? "status" : undefined}
      aria-live={live ? "polite" : undefined}
      style={{
        margin: 0,
        display: "flex",
        alignItems: "flex-start",
        gap: space.sm,
        borderLeft: `3px solid ${BAR[tone]}`,
        background: `linear-gradient(90deg, ${WASH[tone]}, rgba(255, 255, 255, 0.02))`,
        borderRadius: 12,
        padding: "9px 12px 9px 10px",
        fontFamily: font.body,
        fontSize: 13,
        lineHeight: 1.4,
        color: color.ink900,
      }}
    >
      <Icon name={ICON[tone]} size={16} color={BAR[tone]} style={{ marginTop: 1 }} />
      <span>{children}</span>
    </p>
  );
}
