import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import type { ReactNode } from "react";

import { Button } from "@resort/ui";

import { AdminPanel } from "./components/AdminPanel.js";
import { LedgerList } from "./components/LedgerList.js";
import { PerksPanel } from "./components/PerksPanel.js";
import { WalletCard } from "./components/WalletCard.js";
import {
  fetchLedger,
  fetchPerks,
  fetchProperties,
  fetchWallet,
  loyaltyQueryKeys,
} from "./lib/api.js";
import { describeError, isUnauthorized } from "./lib/graphql.js";
import { eyebrowStyle, mutedStyle, rootStyle, theme } from "./theme.js";

export type ShellRole = "GUEST" | "STAFF" | "PROPERTY_ADMIN" | "GROUP_ADMIN";

/** Session scope passed by the shell. Every field is optional so the remote can
 * render (and degrade to a sign-in card) before the shell hydrates. */
export type ShellScope = {
  accountId?: string;
  role?: ShellRole;
  propertyId?: string;
  propertySlug?: string;
  propertyName?: string;
};

export type LoyaltyWidgetProps = ShellScope;

function Frame({ children }: { children: ReactNode }) {
  return (
    <section style={rootStyle} aria-label="Resort Rewards loyalty">
      {children}
    </section>
  );
}

function SignInCard({ propertyLabel }: { propertyLabel?: string }) {
  return (
    <Frame>
      <p style={eyebrowStyle}>{propertyLabel ?? "Resort Rewards"}</p>
      <h2 style={{ margin: 0, fontSize: "1.35rem" }}>Sign in to view your wallet</h2>
      <p style={{ ...mutedStyle, fontSize: 14, maxWidth: 520 }}>
        Points, tier progress, property perks and the demand-boost ledger appear here once you are
        signed in. Use the sign-in panel in the shell header — the session is a secure cookie, so no
        points are stored in this browser.
      </p>
      <div
        style={{
          border: `1px dashed ${theme.border}`,
          borderRadius: 10,
          padding: 12,
          color: theme.goldBright,
          fontSize: 13,
        }}
      >
        Demo members can sign in from the shell as guest, staff or admin.
      </div>
    </Frame>
  );
}

export function LoyaltyWidget(props: ShellScope = {}) {
  const adminRole =
    props.role === "PROPERTY_ADMIN" || props.role === "GROUP_ADMIN" ? props.role : undefined;
  const isAdmin = adminRole !== undefined;

  // The shell normally passes a property; when it cannot, resolve Marina Bay
  // (or the first property) so the admin preview and perks still have a scope.
  const needsProperties = !props.propertyId || isAdmin;
  const propertiesQuery = useQuery({
    queryKey: loyaltyQueryKeys.properties,
    queryFn: ({ signal }) => fetchProperties(signal),
    enabled: needsProperties,
    staleTime: 60_000,
    retry: 1,
  });

  const defaultProperty = useMemo(() => {
    const list = propertiesQuery.data;
    if (!list || list.length === 0) return undefined;
    return list.find((property) => property.slug === "marina-bay") ?? list[0];
  }, [propertiesQuery.data]);

  const propertyId = props.propertyId ?? defaultProperty?.id;
  const scopedProperty = props.propertyId
    ? propertiesQuery.data?.find((property) => property.id === props.propertyId)
    : defaultProperty;
  const propertyLabel = props.propertyName ?? scopedProperty?.name ?? props.propertySlug;

  const walletQuery = useQuery({
    queryKey: loyaltyQueryKeys.wallet,
    queryFn: ({ signal }) => fetchWallet(signal),
    retry: (failureCount, error) => !isUnauthorized(error) && failureCount < 1,
  });

  const wallet = walletQuery.data;

  const ledgerQuery = useQuery({
    queryKey: loyaltyQueryKeys.ledger,
    queryFn: ({ signal }) => fetchLedger(signal),
    enabled: wallet != null,
    retry: 1,
  });

  const perksQuery = useQuery({
    queryKey: loyaltyQueryKeys.perks(propertyId),
    queryFn: ({ signal }) => fetchPerks(propertyId, signal),
    enabled: wallet != null,
    retry: 1,
  });

  if (walletQuery.isError) {
    if (isUnauthorized(walletQuery.error)) return <SignInCard propertyLabel={propertyLabel} />;
    return (
      <Frame>
        <p style={eyebrowStyle}>{propertyLabel ?? "Resort Rewards"}</p>
        <h2 style={{ margin: 0, fontSize: "1.35rem" }}>Wallet unavailable</h2>
        <p style={{ ...mutedStyle, fontSize: 14, color: theme.danger }}>
          {describeError(walletQuery.error)}
        </p>
        <div>
          <Button type="button" variant="ghost" onClick={() => void walletQuery.refetch()}>
            Retry
          </Button>
        </div>
      </Frame>
    );
  }

  if (!wallet) {
    return (
      <Frame>
        <p style={eyebrowStyle}>{propertyLabel ?? "Resort Rewards"}</p>
        <p role="status" style={{ ...mutedStyle, fontSize: 14 }}>
          Loading your wallet…
        </p>
      </Frame>
    );
  }

  return (
    <section style={rootStyle} aria-label="Resort Rewards loyalty">
      <header
        style={{
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "space-between",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <div>
          <p style={eyebrowStyle}>Resort Rewards</p>
          <h2 style={{ margin: 0, fontSize: "clamp(1.35rem, 3vw, 1.9rem)" }}>Wallet &amp; perks</h2>
        </div>
        <p style={{ ...mutedStyle, fontSize: 12, margin: 0 }}>
          {propertyLabel ?? "Group-wide"} · live from the loyalty ledger
        </p>
      </header>

      <div
        style={{
          display: "grid",
          gap: 16,
          gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
          alignItems: "start",
        }}
      >
        <WalletCard wallet={wallet} propertyName={propertyLabel} />
        <PerksPanel
          perks={perksQuery.data ?? []}
          walletPoints={wallet.points}
          isLoading={perksQuery.isPending}
          errorText={perksQuery.isError ? describeError(perksQuery.error) : null}
        />
      </div>

      <LedgerList
        entries={ledgerQuery.data ?? []}
        isLoading={ledgerQuery.isPending}
        errorText={ledgerQuery.isError ? describeError(ledgerQuery.error) : null}
      />

      {adminRole ? (
        <AdminPanel propertyId={propertyId} property={scopedProperty} role={adminRole} />
      ) : null}
    </section>
  );
}
