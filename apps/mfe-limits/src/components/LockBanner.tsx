import type { ReactNode } from "react";

import type { PlayLimits } from "../lib/limits.js";
import { monoStyle, palette } from "../theme.js";

export type NoticeTone = "success" | "danger" | "info";

/**
 * Red lock banner. It renders whenever the server flag is set *or* the server
 * spend has reached the cap, per the packet: the UI must never wait for
 * `locked` alone while the numbers already prove the cap is hit.
 */
export function LockBanner({
  limits,
  blockedReason,
}: {
  limits: PlayLimits;
  blockedReason: string;
}) {
  return (
    <section
      role="alert"
      aria-labelledby="limits-lock-heading"
      style={{
        border: `1px solid ${palette.danger}`,
        borderRadius: 12,
        background: palette.dangerWash,
        padding: 16,
        display: "grid",
        gap: 6,
      }}
    >
      <p
        style={{
          margin: 0,
          display: "flex",
          alignItems: "center",
          gap: 8,
          fontSize: 11,
          fontWeight: 700,
          letterSpacing: 1.6,
          textTransform: "uppercase",
          color: palette.danger,
        }}
      >
        <span
          className="resort-limits-lock-dot"
          aria-hidden="true"
          style={{
            width: 9,
            height: 9,
            borderRadius: "50%",
            background: palette.danger,
            boxShadow: `0 0 0 4px ${palette.danger}22`,
          }}
        />
        Server-authoritative lock
      </p>
      <h3 id="limits-lock-heading" style={{ margin: 0, fontSize: 18, color: palette.text }}>
        Top-ups locked
      </h3>
      <p style={{ margin: 0, fontSize: 13, lineHeight: 1.55, color: palette.text }}>
        {blockedReason}
      </p>
      <p style={{ ...monoStyle, marginTop: 2 }}>
        locked={String(limits.locked)} · spentTodayCents={limits.spentTodayCents} · dailyCapCents=
        {limits.dailyCapCents === null ? "null" : limits.dailyCapCents}
      </p>
    </section>
  );
}

export function StatusNotice({ tone, children }: { tone: NoticeTone; children: ReactNode }) {
  const background =
    tone === "danger"
      ? palette.dangerWash
      : tone === "success"
        ? palette.successWash
        : palette.infoWash;
  const color =
    tone === "danger" ? palette.danger : tone === "success" ? palette.green : palette.goldBright;
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      aria-live="polite"
      style={{
        border: `1px solid ${color}66`,
        borderRadius: 10,
        background,
        padding: "10px 12px",
        fontSize: 13,
        lineHeight: 1.5,
        color: palette.text,
      }}
    >
      {children}
    </div>
  );
}
