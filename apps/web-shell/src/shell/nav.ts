import { useCallback, useEffect, useState } from "react";

import type { IconName } from "@resort/ui";

import type { AccountRole } from "../lib/auth.js";

/**
 * Destinations are role-scoped workspaces, not one app with hidden tabs: a
 * staff account never sees a guest wallet, and a property admin never sees the
 * group console. The first entry of each list is where that role lands.
 */
export type TabId =
  | "home"
  | "wallet"
  | "book"
  | "limits"
  | "desk"
  | "events"
  | "properties"
  | "team"
  | "tiers"
  | "logs";

export type TabDef = {
  id: TabId;
  label: string;
  icon: IconName;
  title: string;
};

const GUEST_HOME: TabDef = { id: "home", label: "Home", icon: "home", title: "Home" };
const ADMIN_HOME: TabDef = {
  id: "home",
  label: "Dashboard",
  icon: "home",
  title: "Property dashboard",
};
const GROUP_HOME: TabDef = {
  id: "home",
  label: "Overview",
  icon: "home",
  title: "Group overview",
};
const WALLET: TabDef = { id: "wallet", label: "Wallet", icon: "wallet", title: "Wallet" };
const BOOK: TabDef = { id: "book", label: "Book", icon: "ticket", title: "Book" };
const LIMITS: TabDef = { id: "limits", label: "Limits", icon: "shield", title: "Play limits" };
const DESK: TabDef = { id: "desk", label: "Desk", icon: "scan", title: "Front desk" };
const EVENTS: TabDef = { id: "events", label: "Events", icon: "calendar", title: "Events" };
const PROPERTIES: TabDef = {
  id: "properties",
  label: "Properties",
  icon: "building",
  title: "Properties",
};
const TEAM: TabDef = { id: "team", label: "Team", icon: "user", title: "Team" };
const TIERS: TabDef = {
  id: "tiers",
  label: "Tiers",
  icon: "sparkles",
  title: "Loyalty tiers",
};
const LOGS: TabDef = { id: "logs", label: "Logs", icon: "logs", title: "Audit log" };

const TABS_BY_ROLE: Readonly<Record<AccountRole, readonly TabDef[]>> = {
  GUEST: [GUEST_HOME, WALLET, BOOK, LIMITS],
  STAFF: [DESK, EVENTS],
  PROPERTY_ADMIN: [ADMIN_HOME, TEAM, EVENTS, TIERS, LOGS],
  GROUP_ADMIN: [GROUP_HOME, PROPERTIES, TEAM, TIERS, LOGS],
};

export function tabsForRole(role: AccountRole): readonly TabDef[] {
  return TABS_BY_ROLE[role];
}

/** The role's landing tab — `home` for guests and admins, `desk` for staff. */
export function landingTab(role: AccountRole): TabId {
  return TABS_BY_ROLE[role][0]?.id ?? "home";
}

function readHash(): string {
  return window.location.hash.replace(/^#\/?/, "");
}

/** Hash navigation without a router dependency; back/forward work on mobile. */
export function useHashTab(tabs: readonly TabDef[]): {
  tab: TabId;
  setTab: (next: TabId) => void;
} {
  const [tab, setTabState] = useState<TabId>(() => {
    const requested = readHash();
    return tabs.find((entry) => entry.id === requested)?.id ?? tabs[0]?.id ?? "home";
  });

  useEffect(() => {
    const allowed = new Set(tabs.map((entry) => entry.id));
    if (!allowed.has(tab)) setTabState(tabs[0]?.id ?? "home");
  }, [tabs, tab]);

  useEffect(() => {
    const onHashChange = (): void => {
      const requested = readHash();
      const next = tabs.find((entry) => entry.id === requested);
      if (next) setTabState(next.id);
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [tabs]);

  const setTab = useCallback((next: TabId) => {
    setTabState(next);
    if (window.location.hash !== `#/${next}`) {
      window.history.replaceState(null, "", `#/${next}`);
    }
  }, []);

  return { tab, setTab };
}
