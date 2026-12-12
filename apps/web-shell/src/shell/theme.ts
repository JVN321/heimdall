/** Dark resort palette for the shell chrome; federated widgets style their own cards. */
export const theme = {
  bg: "#0b0b0b",
  surface: "#141414",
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
} as const;

export const eyebrowStyle = {
  margin: 0,
  fontSize: 11,
  fontWeight: 600,
  letterSpacing: 2.2,
  textTransform: "uppercase" as const,
  color: theme.muted,
};

export const fieldLabelStyle = {
  display: "block",
  marginBottom: 6,
  fontSize: 12,
  fontWeight: 600,
  letterSpacing: 0.6,
  color: theme.muted,
};

export const inputStyle = {
  width: "100%",
  boxSizing: "border-box" as const,
  padding: "11px 13px",
  borderRadius: 10,
  border: `1px solid ${theme.borderStrong}`,
  background: theme.bg,
  color: theme.text,
  fontSize: 15,
  fontFamily: "inherit",
};

export const selectStyle = {
  ...inputStyle,
  padding: "8px 12px",
  fontSize: 14,
  cursor: "pointer",
  minWidth: 190,
};

export const cardStyle = {
  border: `1px solid ${theme.border}`,
  borderRadius: 16,
  background: theme.surface,
};
