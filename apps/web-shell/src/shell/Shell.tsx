import { lazy, Suspense, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Icon, ThemeToggle, Wordmark, color, font, radius, shadow } from "@resort/ui";

import { fetchProperties, logout, shellQueryKeys, type Account } from "../lib/auth.js";
import { useLiveEvents } from "../lib/events.js";
import { describeError } from "../lib/graphql.js";
import { AppBar } from "../components/AppBar.js";
import { AccountSheet } from "../components/AccountSheet.js";
import { LiveActivityStrip } from "../components/LiveActivity.js";
import { RemoteErrorBoundary, RemoteLoading } from "../components/RemoteErrorBoundary.js";
import { TabBar } from "../components/TabBar.js";
import { HomeScreen } from "../screens/HomeScreen.js";
import { ShellProvider, useShell } from "./context.js";
import { tabsForRole, useHashTab, type TabId } from "./nav.js";
import type { ShellScope } from "./scope.js";
import { theme } from "./theme.js";

// Remotes publish named exports; React.lazy insists on a default export.
const LoyaltyWidget = lazy(() =>
  import("mfe_loyalty/Widget").then((module) => ({ default: module.LoyaltyWidget })),
);
const ShowsWidget = lazy(() =>
  import("mfe_shows/Widget").then((module) => ({ default: module.ShowsWidget })),
);
const LimitsWidget = lazy(() =>
  import("mfe_limits/Widget").then((module) => ({ default: module.LimitsWidget })),
);

function RemotePanel({ tab, scope }: { tab: TabId; scope: ShellScope }) {
  if (tab === "wallet") {
    return (
      <RemoteErrorBoundary remote="mfe-loyalty">
        <Suspense fallback={<RemoteLoading remote="mfe-loyalty" />}>
          <LoyaltyWidget {...scope} />
        </Suspense>
      </RemoteErrorBoundary>
    );
  }
  if (tab === "limits") {
    return (
      <RemoteErrorBoundary remote="mfe-limits">
        <Suspense fallback={<RemoteLoading remote="mfe-limits" />}>
          <LimitsWidget {...scope} />
        </Suspense>
      </RemoteErrorBoundary>
    );
  }
  return (
    <RemoteErrorBoundary remote="mfe-shows">
      <Suspense fallback={<RemoteLoading remote="mfe-shows" />}>
        <ShowsWidget {...scope} />
      </Suspense>
    </RemoteErrorBoundary>
  );
}

function RailNav({
  tabs,
  active,
  onSelect,
  onOpenAccount,
}: {
  tabs: ReturnType<typeof tabsForRole>;
  active: TabId;
  onSelect: (tab: TabId) => void;
  onOpenAccount: () => void;
}) {
  return (
    <aside className="hd-rail" aria-label="Main">
      <div style={{ display: "flex", alignItems: "center", gap: 9, padding: "0 6px 18px" }}>
        <Wordmark size={19} />
      </div>
      <nav style={{ display: "grid", gap: 6 }}>
        {tabs.map((tab) => {
          const activeTab = tab.id === active;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelect(tab.id)}
              aria-current={activeTab ? "page" : undefined}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                minHeight: 46,
                padding: "0 12px",
                border: "1px solid transparent",
                borderRadius: radius.soft,
                background: activeTab
                  ? "linear-gradient(135deg, var(--hd-gold-bright), var(--hd-yellow) 62%)"
                  : "transparent",
                color: activeTab ? "#14100A" : color.ink900,
                fontFamily: font.body,
                fontSize: 14,
                fontWeight: activeTab ? 700 : 500,
                boxShadow: activeTab ? shadow.gold : shadow.none,
                textAlign: "left",
                cursor: "pointer",
              }}
            >
              <Icon name={tab.icon} size={19} />
              {tab.label}
            </button>
          );
        })}
      </nav>
      <div style={{ flex: 1 }} />
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <ThemeToggle compact />
        <Button variant="ghost" size="sm" onClick={onOpenAccount} style={{ flex: 1 }}>
          <Icon name="user" size={16} />
          Account
        </Button>
      </div>
    </aside>
  );
}

type ShellFrameProps = {
  propertiesError: string | null;
  propertiesRetrying: boolean;
  onRetryProperties: () => void;
};

function ShellFrame({ propertiesError, propertiesRetrying, onRetryProperties }: ShellFrameProps) {
  const {
    account,
    role,
    properties,
    selectedProperty,
    selectedPropertyId,
    setSelectedPropertyId,
    canSwitchProperties,
  } = useShell();
  const { connection, messages } = useLiveEvents(account.id);
  const queryClient = useQueryClient();
  const [accountOpen, setAccountOpen] = useState(false);

  const tabs = useMemo(() => tabsForRole(role), [role]);
  const { tab, setTab } = useHashTab(tabs);

  const logoutMutation = useMutation({
    mutationFn: logout,
    onSuccess: () => {
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== "shell" });
      queryClient.setQueryData<Account | null>(shellQueryKeys.me, null);
    },
  });

  // Pinned optional prop bag for every remote; `undefined` never `null`, so a
  // remote's `propertyId?` stays absent until the shell has a real id.
  const scope = useMemo<ShellScope>(
    () => ({
      accountId: account.id,
      role: account.role,
      propertyId: selectedPropertyId ?? undefined,
      propertySlug: selectedProperty?.slug,
      propertyName: selectedProperty?.name,
      tab: tab === "desk" ? "desk" : "book",
    }),
    [account.id, account.role, selectedProperty, selectedPropertyId, tab],
  );

  return (
    <div className="hd-shell">
      <RailNav
        tabs={tabs}
        active={tab}
        onSelect={setTab}
        onOpenAccount={() => setAccountOpen(true)}
      />

      <AppBar
        account={account}
        property={selectedProperty}
        connection={connection}
        title={tabs.find((entry) => entry.id === tab)?.title}
        onOpenAccount={() => setAccountOpen(true)}
        onOpenProperty={() => setAccountOpen(true)}
      />

      <main className="hd-shell-main">
        {propertiesError ? (
          <div
            role="alert"
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
              marginBottom: 14,
              padding: "10px 12px",
              border: `1px solid ${theme.danger}`,
              borderRadius: radius.soft,
              background: theme.dangerWash,
              fontSize: 13,
              color: theme.text,
            }}
          >
            <span>
              <strong>Property list unavailable.</strong> {propertiesError}
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={onRetryProperties}
              disabled={propertiesRetrying}
            >
              {propertiesRetrying ? "Retrying…" : "Retry"}
            </Button>
          </div>
        ) : null}

        {tab === "home" ? (
          <HomeScreen account={account} property={selectedProperty} onNavigate={setTab} />
        ) : (
          <RemotePanel tab={tab} scope={scope} />
        )}
      </main>

      <LiveActivityStrip messages={messages} />
      <TabBar tabs={tabs} active={tab} onSelect={setTab} />

      <AccountSheet
        open={accountOpen}
        onClose={() => setAccountOpen(false)}
        account={account}
        properties={properties}
        selectedPropertyId={selectedPropertyId}
        canSwitchProperties={canSwitchProperties}
        onSelectProperty={(id) => {
          setSelectedPropertyId(id);
          setAccountOpen(false);
        }}
        signingOut={logoutMutation.isPending}
        signOutError={logoutMutation.isError ? describeError(logoutMutation.error) : null}
        onSignOut={() => logoutMutation.mutate()}
      />
    </div>
  );
}

export function Shell({ account }: { account: Account }) {
  const propertiesQuery = useQuery({
    queryKey: shellQueryKeys.properties,
    queryFn: fetchProperties,
    staleTime: 60_000,
  });

  return (
    <ShellProvider account={account} properties={propertiesQuery.data ?? []}>
      <ShellFrame
        propertiesError={propertiesQuery.isError ? describeError(propertiesQuery.error) : null}
        propertiesRetrying={propertiesQuery.isFetching}
        onRetryProperties={() => {
          void propertiesQuery.refetch();
        }}
      />
    </ShellProvider>
  );
}
