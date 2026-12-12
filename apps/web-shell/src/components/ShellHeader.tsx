import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@resort/ui";

import { logout, shellQueryKeys, type Account } from "../lib/auth.js";
import { describeError } from "../lib/graphql.js";
import { useShell } from "../shell/context.js";
import { theme, eyebrowStyle, selectStyle } from "../shell/theme.js";
import { BrandMark } from "./BrandMark.js";
import { OfflinePasses } from "./OfflinePasses.js";
import { AdminBadge, isAdminRole, RoleBadge } from "./RoleBadge.js";

function PropertySwitcher() {
  const { properties, selectedPropertyId, setSelectedPropertyId } = useShell();
  const hasProperties = properties.length > 0;

  return (
    <label htmlFor="property-switcher" style={{ display: "flex", flexDirection: "column", gap: 3 }}>
      <span style={{ ...eyebrowStyle, fontSize: 10, letterSpacing: 1.6 }}>Property</span>
      <select
        id="property-switcher"
        value={selectedPropertyId ?? ""}
        disabled={!hasProperties}
        onChange={(event) => setSelectedPropertyId(event.target.value)}
        style={selectStyle}
      >
        {hasProperties ? null : (
          <option value="" disabled>
            Loading properties…
          </option>
        )}
        {properties.map((property) => (
          <option key={property.id} value={property.id}>
            {property.name}
            {property.occupancyPct != null ? ` · ${property.occupancyPct}%` : ""}
          </option>
        ))}
      </select>
    </label>
  );
}

function PinnedProperty() {
  const { selectedProperty } = useShell();

  return (
    <div
      role="group"
      style={{ display: "flex", flexDirection: "column", gap: 3 }}
      aria-label="Property pinned to your role"
    >
      <span style={{ ...eyebrowStyle, fontSize: 10, letterSpacing: 1.6 }}>Property</span>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "7px 12px",
          border: `1px solid ${theme.borderStrong}`,
          borderRadius: 10,
          fontSize: 14,
        }}
      >
        <span>{selectedProperty?.name ?? "Property pending"}</span>
        {selectedProperty?.occupancyPct != null ? (
          <span style={{ color: theme.muted, fontSize: 12 }}>
            {selectedProperty.occupancyPct}%
          </span>
        ) : null}
        <span
          style={{
            padding: "1px 6px",
            borderRadius: 4,
            border: `1px solid ${theme.borderStrong}`,
            color: theme.faint,
            fontSize: 9,
            fontWeight: 700,
            letterSpacing: 1.2,
          }}
        >
          PINNED
        </span>
      </div>
    </div>
  );
}

export function ShellHeader() {
  const { account, canSwitchProperties, role } = useShell();
  const queryClient = useQueryClient();

  const logoutMutation = useMutation({
    mutationFn: logout,
    onSuccess: () => {
      // Widget caches are member-scoped; auth state is root "shell" data.
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== "shell" });
      queryClient.setQueryData<Account | null>(shellQueryKeys.me, null);
    },
  });

  return (
    <header
      style={{
        position: "sticky",
        top: 0,
        zIndex: 20,
        borderBottom: `1px solid ${theme.border}`,
        background: "rgba(11, 11, 11, 0.92)",
        backdropFilter: "blur(12px)",
        WebkitBackdropFilter: "blur(12px)",
      }}
    >
      <div
        style={{
          maxWidth: 1440,
          margin: "0 auto",
          padding: "14px 24px",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <BrandMark />
          <div>
            <p style={{ ...eyebrowStyle, fontSize: 10, letterSpacing: 2 }}>Aurelia Resorts</p>
            <p style={{ margin: "2px 0 0", fontSize: 20, fontWeight: 700, letterSpacing: 0.2 }}>
              Resort Rewards
            </p>
          </div>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 16 }}>
          {canSwitchProperties ? <PropertySwitcher /> : <PinnedProperty />}

          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span style={{ fontSize: 14, fontWeight: 600 }}>{account.displayName}</span>
            <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <RoleBadge role={role} />
              {isAdminRole(role) ? <AdminBadge /> : null}
            </span>
          </div>

          <OfflinePasses />

          <Button
            type="button"
            variant="ghost"
            onClick={() => logoutMutation.mutate()}
            disabled={logoutMutation.isPending}
            style={{ padding: "8px 14px", fontSize: 13, borderColor: theme.borderStrong }}
          >
            {logoutMutation.isPending ? "Signing out…" : "Sign out"}
          </Button>
        </div>
      </div>

      <div
        aria-live="polite"
        style={{ maxWidth: 1440, margin: "0 auto", padding: "0 24px", color: theme.danger }}
      >
        {logoutMutation.isError ? (
          <p role="alert" style={{ margin: "0 0 10px", fontSize: 13 }}>
            {describeError(logoutMutation.error)}
          </p>
        ) : null}
      </div>
    </header>
  );
}
