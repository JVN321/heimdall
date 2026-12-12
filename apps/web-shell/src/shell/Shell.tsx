import { lazy, Suspense, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@resort/ui";

import { fetchProperties, shellQueryKeys, type Account, type AccountRole } from "../lib/auth.js";
import { useLiveEvents } from "../lib/events.js";
import { describeError } from "../lib/graphql.js";
import { LiveActivityStrip, LiveConnectionDot } from "../components/LiveActivity.js";
import { RemoteErrorBoundary, RemoteLoading } from "../components/RemoteErrorBoundary.js";
import { ShellHeader } from "../components/ShellHeader.js";
import { ShellProvider, useShell } from "./context.js";
import type { ShellScope } from "./scope.js";
import { cardStyle, eyebrowStyle, theme } from "./theme.js";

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

function LoyaltyPanel({ scope }: { scope: ShellScope }) {
  return (
    <RemoteErrorBoundary remote="mfe-loyalty">
      <Suspense fallback={<RemoteLoading remote="mfe-loyalty" />}>
        <LoyaltyWidget {...scope} />
      </Suspense>
    </RemoteErrorBoundary>
  );
}

function ShowsPanel({ scope }: { scope: ShellScope }) {
  return (
    <RemoteErrorBoundary remote="mfe-shows">
      <Suspense fallback={<RemoteLoading remote="mfe-shows" />}>
        <ShowsWidget {...scope} />
      </Suspense>
    </RemoteErrorBoundary>
  );
}

function LimitsPanel({ scope }: { scope: ShellScope }) {
  return (
    <RemoteErrorBoundary remote="mfe-limits">
      <Suspense fallback={<RemoteLoading remote="mfe-limits" />}>
        <LimitsWidget {...scope} />
      </Suspense>
    </RemoteErrorBoundary>
  );
}

function greetingForNow(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function roleSubtitle(role: AccountRole, propertyName: string | null): string {
  switch (role) {
    case "STAFF":
      return `Front-desk check-in for ${propertyName ?? "your property"}.`;
    case "PROPERTY_ADMIN":
      return `Property operations and occupancy controls for ${propertyName ?? "your property"}.`;
    case "GROUP_ADMIN":
      return "Group operations across every property, with live occupancy control.";
    case "GUEST":
      return "Your points, bookings and group-wide play limits — live.";
    default:
      return "Your resort account, live.";
  }
}

type ShellFrameProps = {
  propertiesError: string | null;
  propertiesRetrying: boolean;
  onRetryProperties: () => void;
};

function ShellFrame({ propertiesError, propertiesRetrying, onRetryProperties }: ShellFrameProps) {
  const { account, role, selectedProperty, selectedPropertyId } = useShell();
  const { connection, messages } = useLiveEvents(account.id);
  const isStaff = role === "STAFF";
  const firstName = account.displayName.split(" ")[0] ?? account.displayName;
  const propertyName = selectedProperty?.name ?? null;

  // Pinned optional prop bag for every remote; `undefined` never `null`, so a
  // remote's `propertyId?` stays absent until the shell has a real id.
  const scope = useMemo<ShellScope>(
    () => ({
      accountId: account.id,
      role: account.role,
      propertyId: selectedPropertyId ?? undefined,
      propertySlug: selectedProperty?.slug,
      propertyName: selectedProperty?.name,
    }),
    [account.id, account.role, selectedProperty, selectedPropertyId],
  );

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        background: theme.bg,
        color: theme.text,
      }}
    >
      <ShellHeader />

      <main
        style={{
          flex: 1,
          width: "100%",
          maxWidth: 1440,
          margin: "0 auto",
          padding: "30px 24px 52px",
          boxSizing: "border-box",
        }}
      >
        <section
          aria-labelledby="dashboard-heading"
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "flex-end",
            justifyContent: "space-between",
            gap: 14,
            marginBottom: 24,
          }}
        >
          <div>
            <p style={eyebrowStyle}>
              {propertyName ? propertyName : "All properties"}
              {role === "GUEST" ? " · member view" : ""}
            </p>
            <h1
              id="dashboard-heading"
              style={{ margin: "8px 0 0", fontSize: 32, letterSpacing: -0.7, lineHeight: 1.1 }}
            >
              {greetingForNow()}, {firstName}.
            </h1>
            <p style={{ margin: "8px 0 0", maxWidth: 660, color: theme.muted, lineHeight: 1.55 }}>
              {roleSubtitle(role, propertyName)}
            </p>
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 8 }}>
            <LiveConnectionDot connection={connection} />
            <p style={{ margin: 0, fontSize: 12, color: theme.faint }}>
              Signed in as {account.email}
            </p>
          </div>
        </section>

        {isStaff ? (
          <section
            role="note"
            style={{
              ...cardStyle,
              display: "flex",
              flexWrap: "wrap",
              gap: 8,
              alignItems: "baseline",
              padding: "12px 16px",
              marginBottom: 20,
              borderColor: "rgba(184, 134, 11, 0.35)",
              background: theme.goldWash,
              fontSize: 13.5,
            }}
          >
            <strong style={{ color: theme.goldBright }}>Property scoped.</strong>
            <span style={{ color: theme.muted }}>
              This session only covers {propertyName ?? "your assigned property"}. Check-in is
              limited to reservations at that property.
            </span>
          </section>
        ) : null}

        {propertiesError ? (
          <section
            role="alert"
            style={{
              ...cardStyle,
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              padding: "12px 16px",
              marginBottom: 20,
              borderColor: "rgba(224, 122, 106, 0.5)",
              background: theme.dangerWash,
              fontSize: 13.5,
            }}
          >
            <span>
              <strong>Property list unavailable.</strong> {propertiesError}
            </span>
            <Button
              type="button"
              variant="ghost"
              onClick={onRetryProperties}
              disabled={propertiesRetrying}
              style={{ padding: "6px 12px", fontSize: 12, borderColor: theme.borderStrong }}
            >
              {propertiesRetrying ? "Retrying…" : "Retry"}
            </Button>
          </section>
        ) : null}

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 360px), 1fr))",
            gap: 20,
            alignItems: "start",
          }}
        >
          {isStaff ? null : <LoyaltyPanel scope={scope} />}
          <ShowsPanel scope={scope} />
          {isStaff ? null : <LimitsPanel scope={scope} />}
        </div>
      </main>

      <LiveActivityStrip messages={messages} />

      <footer
        style={{
          borderTop: `1px solid ${theme.border}`,
          padding: "16px 24px",
          color: theme.faint,
          fontSize: 12,
        }}
      >
        <div
          style={{
            maxWidth: 1440,
            margin: "0 auto",
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            gap: 8,
          }}
        >
          <span>Resort Rewards · demo prototype</span>
          <span>
            {propertyName ?? "Property pending"}
            {selectedProperty?.occupancyPct != null
              ? ` · ${selectedProperty.occupancyPct}% occupancy`
              : ""}
          </span>
        </div>
      </footer>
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
