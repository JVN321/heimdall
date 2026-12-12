import { useCallback, useEffect, useState } from "react";

import type { IconName } from "@resort/ui";

import type { AccountRole } from "../lib/auth.js";

export type TabId = "home" | "wallet" | "book" | "limits" | "desk";

export type TabDef = {
  id: TabId;
  label: string;
  icon: IconName;
  title: string;
};

const HOME: TabDef = { id: "home", label: "Home", icon: "home", title: "Home" };
const WALLET: TabDef = { id: "wallet", label: "Wallet", icon: "wallet", title: "Wallet" };
const BOOK: TabDef = { id: "book", label: "Book", icon: "ticket", title: "Book" };
const LIMITS: TabDef = { id: "limits", label: "Limits", icon: "shield", title: "Play limits" };
const DESK: TabDef = { id: "desk", label: "Desk", icon: "scan", title: "Front desk" };

/** Staff land on the desk; admins keep the member tabs and an admin section. */
export function tabsForRole(role: AccountRole): TabDef[] {
  if (role === "STAFF") return [HOME, DESK];
  return [HOME, WALLET, BOOK, LIMITS];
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
    return tabs.find((entry) => entry.id === requested)?.id ?? "home";
  });

  useEffect(() => {
    const allowed = new Set(tabs.map((entry) => entry.id));
    if (!allowed.has(tab)) setTabState("home");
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
