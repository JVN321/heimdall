import { Pill } from "@resort/ui";

import type { AccountRole } from "../lib/auth.js";

const roleLabels: Record<AccountRole, string> = {
  GUEST: "Guest",
  STAFF: "Staff",
  PROPERTY_ADMIN: "Property admin",
  GROUP_ADMIN: "Group admin",
};

const roleTone: Record<AccountRole, "blue" | "green" | "yellow" | "ink"> = {
  GUEST: "blue",
  STAFF: "green",
  PROPERTY_ADMIN: "yellow",
  GROUP_ADMIN: "ink",
};

export function RoleBadge({ role }: { role: AccountRole }) {
  return <Pill tone={roleTone[role]}>{roleLabels[role]}</Pill>;
}

export function isAdminRole(role: AccountRole): boolean {
  return role === "PROPERTY_ADMIN" || role === "GROUP_ADMIN";
}

export function AdminBadge() {
  return <Pill tone="ink">Admin</Pill>;
}
