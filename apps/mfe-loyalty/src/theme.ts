import type { CSSProperties } from "react";

/** Dark resort palette shared by every surface in this remote. */
export const theme = {
  bg: "#0b0b0b",
  surface: "#141414",
  surfaceAlt: "#1b1b1b",
  text: "#f4f1ea",
  textMuted: "rgba(244, 241, 234, 0.62)",
  gold: "#b8860b",
  goldBright: "#d4a72c",
  border: "#2b2b2b",
  positive: "#8fce9f",
  negative: "#e6a49c",
  danger: "#ff8a80",
} as const;

export const rootStyle: CSSProperties = {
  background: theme.bg,
  color: theme.text,
  border: `1px solid ${theme.border}`,
  borderRadius: 16,
  padding: "clamp(16px, 3vw, 28px)",
  display: "grid",
  gap: 18,
  lineHeight: 1.45,
};

export const cardStyle: CSSProperties = {
  background: theme.surface,
  border: `1px solid ${theme.border}`,
  borderRadius: 14,
  padding: 18,
  display: "grid",
  gap: 10,
  alignContent: "start",
  minWidth: 0,
};

export const eyebrowStyle: CSSProperties = {
  margin: 0,
  fontSize: 11,
  letterSpacing: 2,
  textTransform: "uppercase",
  color: theme.goldBright,
};

export const sectionTitleStyle: CSSProperties = {
  margin: 0,
  fontSize: "1.05rem",
  letterSpacing: 0.4,
};

export const mutedStyle: CSSProperties = {
  margin: 0,
  color: theme.textMuted,
  fontSize: 13,
};

export const inputStyle: CSSProperties = {
  background: theme.bg,
  color: theme.text,
  border: `1px solid ${theme.border}`,
  borderRadius: 8,
  padding: "0.55rem 0.7rem",
  fontSize: "1rem",
  width: "100%",
  maxWidth: 180,
};

export const badgeStyle: CSSProperties = {
  display: "inline-block",
  border: `1px solid ${theme.gold}`,
  borderRadius: 999,
  color: theme.goldBright,
  fontSize: 11,
  fontWeight: 700,
  letterSpacing: 0.6,
  padding: "2px 9px",
  whiteSpace: "nowrap",
};

export const dividerStyle: CSSProperties = {
  border: "none",
  borderTop: `1px solid ${theme.border}`,
  margin: "4px 0",
};
