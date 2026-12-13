import type { ReactNode } from "react";
import { Alert, AlertDescription, AlertTitle, Badge, Icon } from "@resort/ui";

import { isCapReached, type PlayLimits } from "../lib/limits.js";
import { palette, sectionLabelStyle } from "../theme.js";

export type NoticeTone = "success" | "danger" | "info";

const NOTICE_WORD: Record<NoticeTone, string> = {
  success: "Done",
  danger: "Error",
  info: "Note",
};

const NOTICE_ACCENT: Record<NoticeTone, string> = {
  success: palette.green,
  danger: palette.red,
  info: palette.blue,
};

/**
 * Red lock banner. It renders whenever the server flag is set *or* the server
 * spend has reached the cap: the UI must never wait for `locked` alone while
 * the numbers already prove the cap is hit. Flat: a 3px red left edge on a
 * transparent surface, no tinted box. Alert semantics/roles are preserved.
 */
export function LockBanner({ limits }: { limits: PlayLimits }) {
  const capReached = isCapReached(limits);

  return (
    <Alert
      role="status"
      aria-labelledby="limits-lock-heading"
      style={{
        alignItems: "flex-start",
        border: "none",
        borderLeft: `3px solid ${palette.red}`,
        borderRadius: 0,
        background: "transparent",
        padding: "2px 0 2px 14px",
      }}
    >
      <div style={{ display: "grid", gap: 8, flex: 1, minWidth: 0 }}>
        <Badge variant="red" style={{ alignSelf: "flex-start" }}>
          <Icon name="lock" size={12} />
          {limits.locked ? "Locked" : "Cap reached"}
        </Badge>
        <AlertTitle id="limits-lock-heading">Top-ups are locked</AlertTitle>
        <AlertDescription>
          {limits.locked
            ? "Support must reset the account lock."
            : capReached
              ? "Your daily cap is reached. Top-ups resume tomorrow."
              : "Top-ups are unavailable right now."}
        </AlertDescription>
      </div>
    </Alert>
  );
}

export function StatusNotice({ tone, children }: { tone: NoticeTone; children: ReactNode }) {
  const accent = NOTICE_ACCENT[tone];

  return (
    <Alert
      role={tone === "danger" ? "alert" : "status"}
      aria-live="polite"
      style={{
        border: "none",
        borderLeft: `3px solid ${accent}`,
        borderRadius: 0,
        background: "transparent",
        padding: "2px 0 2px 14px",
      }}
    >
      <div style={{ display: "grid", gap: 2, flex: 1, minWidth: 0 }}>
        <AlertTitle style={{ ...sectionLabelStyle, color: accent }}>
          {NOTICE_WORD[tone]}
        </AlertTitle>
        <AlertDescription style={{ color: palette.ink }}>{children}</AlertDescription>
      </div>
    </Alert>
  );
}
