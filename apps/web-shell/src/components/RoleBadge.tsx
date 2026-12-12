import type { AccountRole } from "../lib/auth.js";
import { theme } from "../shell/theme.js";

const roleLabels: Record<AccountRole, string> = {
  GUEST: "Guest",
  STAFF: "Staff",
  PROPERTY_ADMIN: "Property admin",
  GROUP_ADMIN: "Group admin",
};

const roleColors: Record<AccountRole, { color: string; background: string; border: string }> = {
  GUEST: { color: theme.goldBright, background: theme.goldWash, border: "rgba(184, 134, 11, 0.45)" },
  STAFF: { color: "#9cc7e0", background: "rgba(70, 130, 180, 0.16)", border: "rgba(124, 176, 214, 0.4)" },
  PROPERTY_ADMIN: {
    color: "#d8b4fe",
    background: "rgba(147, 51, 234, 0.16)",
    border: "rgba(192, 132, 252, 0.45)",
  },
  GROUP_ADMIN: { color: "#0b0b0b", background: theme.goldBright, border: theme.goldBright },
};

export function RoleBadge({ role }: { role: AccountRole }) {
  const palette = roleColors[role];
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "2px 8px",
        borderRadius: 999,
        border: `1px solid ${palette.border}`,
        background: palette.background,
        color: palette.color,
        fontSize: 11,
        fontWeight: 700,
        letterSpacing: 0.4,
        textTransform: "uppercase",
      }}
    >
      {roleLabels[role]}
    </span>
  );
}

export function isAdminRole(role: AccountRole): boolean {
  return role === "PROPERTY_ADMIN" || role === "GROUP_ADMIN";
}

/** Extra marker required for the two governance roles, separate from the role pill. */
export function AdminBadge() {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "2px 7px",
        borderRadius: 4,
        background: theme.goldWash,
        border: `1px solid ${theme.gold}`,
        color: theme.goldBright,
        fontSize: 10,
        fontWeight: 800,
        letterSpacing: 1.4,
      }}
    >
      ADMIN
    </span>
  );
}
