import type { CSSProperties } from "react";

/** Dark resort palette, kept local because remotes never import the shell. */
export const theme = {
  bg: "#0b0b0b",
  surface: "#141414",
  surfaceRaised: "#191919",
  border: "#2b2b2b",
  borderStrong: "#3a3a3a",
  text: "#f4f1ea",
  muted: "#a9a49a",
  faint: "#7d776f",
  gold: "#b8860b",
  goldBright: "#e0b64a",
  goldWash: "rgba(184, 134, 11, 0.14)",
  danger: "#e07a6a",
  dangerWash: "rgba(179, 38, 30, 0.12)",
  success: "#7fbf9a",
  successWash: "rgba(63, 142, 101, 0.16)",
} as const;

export const cardStyle: CSSProperties = {
  border: `1px solid ${theme.border}`,
  borderRadius: 16,
  background: theme.surface,
  padding: 16,
};

export const insetCardStyle: CSSProperties = {
  border: `1px solid ${theme.border}`,
  borderRadius: 12,
  background: theme.bg,
  padding: 12,
};

export const eyebrowStyle: CSSProperties = {
  margin: 0,
  fontSize: 11,
  fontWeight: 600,
  letterSpacing: 2.2,
  textTransform: "uppercase",
  color: theme.muted,
};

export const sectionHeadingStyle: CSSProperties = {
  margin: "6px 0 0",
  fontSize: 19,
  letterSpacing: -0.3,
  lineHeight: 1.2,
};

export const mutedTextStyle: CSSProperties = {
  margin: 0,
  color: theme.muted,
  fontSize: 13.5,
  lineHeight: 1.5,
};

export const inputStyle: CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  padding: "10px 12px",
  borderRadius: 10,
  border: `1px solid ${theme.borderStrong}`,
  background: theme.bg,
  color: theme.text,
  fontSize: 14,
  fontFamily: "inherit",
};

export const selectStyle: CSSProperties = {
  ...inputStyle,
  padding: "8px 10px",
  cursor: "pointer",
};

export const badgeStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 4,
  padding: "3px 9px",
  borderRadius: 999,
  background: theme.gold,
  color: "#0b0b0b",
  fontWeight: 700,
  fontSize: 12,
  letterSpacing: 0.2,
  whiteSpace: "nowrap",
};

export const pillStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  padding: "2px 8px",
  borderRadius: 999,
  border: `1px solid ${theme.borderStrong}`,
  color: theme.muted,
  fontSize: 11,
  fontWeight: 600,
  letterSpacing: 0.4,
  textTransform: "uppercase",
};
