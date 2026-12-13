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

/**
 * One line of semantic feedback on the shadcn/ui Alert: a flat surface with a
 * single 3px semantic left edge and no other border, shadow or tint.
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
        border: "none",
        borderRadius: 0,
        boxShadow: "none",
        borderLeft: `3px solid ${TONE[tone]}`,
        background: "transparent",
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
