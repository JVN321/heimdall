import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

import type { Account, AccountRole, Property } from "../lib/auth.js";

/**
 * Property-scoped roles cannot move: the BFF rejects reads/writes for other
 * properties, so the switcher would only offer dead ends.
 */
export const PINNED_PROPERTY_ROLES: ReadonlySet<AccountRole> = new Set([
  "STAFF",
  "PROPERTY_ADMIN",
]);

export type ShellContextValue = {
  account: Account;
  role: AccountRole;
  properties: readonly Property[];
  selectedPropertyId: string | null;
  setSelectedPropertyId: (propertyId: string) => void;
  selectedProperty: Property | null;
  canSwitchProperties: boolean;
};

const ShellContext = createContext<ShellContextValue | null>(null);

export type ShellProviderProps = {
  account: Account;
  properties: readonly Property[];
  children: ReactNode;
};

export function ShellProvider({ account, properties, children }: ShellProviderProps) {
  const role = account.role;
  const pinned = PINNED_PROPERTY_ROLES.has(role);
  const [selection, setSelection] = useState<string | null>(null);

  const fallbackPropertyId = useMemo(() => {
    const marinaBay = properties.find((property) => property.slug === "marina-bay");
    return marinaBay?.id ?? properties[0]?.id ?? null;
  }, [properties]);

  // A pinned account keeps its own property even if the list arrives late.
  const pinnedPropertyId = useMemo(() => {
    if (!pinned) return null;
    if (account.propertyId && properties.some((property) => property.id === account.propertyId)) {
      return account.propertyId;
    }
    return fallbackPropertyId;
  }, [account.propertyId, fallbackPropertyId, pinned, properties]);

  const selectedPropertyId = pinned
    ? pinnedPropertyId
    : selection && properties.some((property) => property.id === selection)
      ? selection
      : fallbackPropertyId;

  const setSelectedPropertyId = useCallback(
    (propertyId: string) => {
      if (PINNED_PROPERTY_ROLES.has(role)) return;
      setSelection(propertyId);
    },
    [role],
  );

  const value = useMemo<ShellContextValue>(() => {
    const selectedProperty =
      properties.find((property) => property.id === selectedPropertyId) ?? null;
    return {
      account,
      role,
      properties,
      selectedPropertyId,
      setSelectedPropertyId,
      selectedProperty,
      canSwitchProperties: !pinned,
    };
  }, [account, pinned, properties, role, selectedPropertyId, setSelectedPropertyId]);

  return <ShellContext.Provider value={value}>{children}</ShellContext.Provider>;
}

export function useShell(): ShellContextValue {
  const value = useContext(ShellContext);
  if (!value) throw new Error("useShell must be used inside <ShellProvider>");
  return value;
}
