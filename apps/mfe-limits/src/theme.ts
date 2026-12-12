import type { CSSProperties } from "react";

/** Dark resort palette shared with the shell's chrome, local to this remote. */
export const palette = {
  bg: "#0b0b0b",
  surface: "#141414",
  surfaceRaised: "#1a1a1a",
  border: "#2b2b2b",
  borderStrong: "#3a3a3a",
  text: "#f4f1ea",
  muted: "#a9a49a",
  faint: "#7d776f",
  gold: "#b8860b",
  goldBright: "#e0b64a",
  goldWash: "rgba(184, 134, 11, 0.14)",
  green: "#4caf7d",
  amber: "#e0b64a",
  danger: "#e07a6a",
  dangerWash: "rgba(179, 38, 30, 0.16)",
  successWash: "rgba(76, 175, 125, 0.12)",
  infoWash: "rgba(224, 182, 74, 0.1)",
} as const;

export const cardStyle: CSSProperties = {
  border: `1px solid ${palette.border}`,
  borderRadius: 16,
  background: palette.surface,
  color: palette.text,
  padding: 20,
  boxSizing: "border-box",
};

export const innerCardStyle: CSSProperties = {
  border: `1px solid ${palette.border}`,
  borderRadius: 12,
  background: palette.surfaceRaised,
  padding: 16,
  boxSizing: "border-box",
};

export const eyebrowStyle: CSSProperties = {
  margin: 0,
  fontSize: 11,
  fontWeight: 600,
  letterSpacing: 2.2,
  textTransform: "uppercase",
  color: palette.muted,
};

export const titleStyle: CSSProperties = {
  margin: "8px 0 0",
  fontSize: 22,
  lineHeight: 1.2,
  letterSpacing: -0.3,
};

export const subtitleStyle: CSSProperties = {
  margin: "8px 0 0",
  fontSize: 13.5,
  lineHeight: 1.55,
  color: palette.muted,
};

export const sectionLabelStyle: CSSProperties = {
  margin: 0,
  fontSize: 11,
  fontWeight: 600,
  letterSpacing: 1.2,
  textTransform: "uppercase",
  color: palette.faint,
};

export const labelStyle: CSSProperties = {
  display: "block",
  marginBottom: 6,
  fontSize: 12,
  fontWeight: 600,
  letterSpacing: 0.4,
  color: palette.muted,
};

export const inputStyle: CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  padding: "10px 12px",
  borderRadius: 9,
  border: `1px solid ${palette.borderStrong}`,
  background: palette.bg,
  color: palette.text,
  fontSize: 15,
  fontFamily: "inherit",
};

export const hintStyle: CSSProperties = {
  margin: "6px 0 0",
  fontSize: 11.5,
  lineHeight: 1.45,
  color: palette.faint,
};

export const errorTextStyle: CSSProperties = {
  margin: "6px 0 0",
  fontSize: 12,
  lineHeight: 1.4,
  color: palette.danger,
};

export const monoStyle: CSSProperties = {
  margin: 0,
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace',
  fontSize: 11.5,
  lineHeight: 1.5,
  color: palette.faint,
};

/**
 * Plain CSS (no framework, no loader) for states inline styles cannot express:
 * focus rings, hover, and a reduced-motion-safe pulse on the locked banner.
 */
export const LIMITS_CSS = `
.resort-limits-shell input:focus-visible {
  outline: 2px solid #e0b64a;
  outline-offset: 1px;
}
.resort-limits-shell button:focus-visible {
  outline: 2px solid #e0b64a;
  outline-offset: 2px;
}
.resort-limits-shell button:hover:not(:disabled) {
  filter: brightness(1.08);
}
.resort-limits-shell a {
  color: #e0b64a;
}
@media (prefers-reduced-motion: no-preference) {
  .resort-limits-lock-dot {
    animation: resort-limits-pulse 1.8s ease-in-out infinite;
  }
}
@keyframes resort-limits-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.45; }
}
`;
