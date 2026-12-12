import type { ReactNode } from "react";

import { Alert, AlertDescription, Icon } from "@resort/ui";
import type { IconName } from "@resort/ui";

import { color, font, space } from "../theme.js";

export type NoticeTone = "success" | "error" | "warning";

const ICON: Record<NoticeTone, IconName> = {
  success: "check",
  error: "lock",
  warning: "alert",
};

const TONE: Record<NoticeTone, string> = {
  success: color.green,
  error: color.red,
  warning: color.yellow,
};

/** A tinted wash over the frosted alert surface — never a flat opaque fill. */
const WASH: Record<NoticeTone, string> = {
  success: color.greenWash,
  error: color.redWash,
  warning: color.yellowWash,
};

/**
 * One line of semantic feedback on the shadcn/ui Alert, tinted by meaning.
 * `live` is set for mutation feedback only.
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
    <Alert
      role={live ? "status" : "alert"}
      aria-live={live ? "polite" : undefined}
      style={{
        alignItems: "flex-start",
        gap: space.sm,
        padding: "10px 12px",
        borderColor: TONE[tone],
        backgroundImage: `linear-gradient(90deg, ${WASH[tone]}, transparent 72%)`,
      }}
    >
      <Icon name={ICON[tone]} size={16} color={TONE[tone]} style={{ marginTop: 1 }} />
      <AlertDescription
        style={{
          margin: 0,
          fontFamily: font.body,
          fontSize: 13,
          lineHeight: 1.45,
          color: color.ink900,
        }}
      >
        {children}
      </AlertDescription>
    </Alert>
  );
}
