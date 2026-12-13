import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";

import { Icon, ShadcnButton, Skeleton } from "@resort/ui";

import { LedgerList } from "./components/LedgerList.js";
import { ManageSheet } from "./components/ManageSheet.js";
import { Notice } from "./components/Notice.js";
import { PerksPanel } from "./components/PerksPanel.js";
import { WalletCard } from "./components/WalletCard.js";
import {
  fetchLedger,
  fetchLoyaltyTiers,
  fetchPerks,
  fetchProperties,
  fetchWallet,
  loyaltyQueryKeys,
} from "./lib/api.js";
import { describeError, isUnauthorized } from "./lib/graphql.js";
import { color, rootStyle, space, srOnlyStyle, type } from "./theme.js";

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
    <section style={rootStyle} aria-label="Heimdall wallet">
      {children}
    </section>
  );
}

function ScreenHeading({ propertyLabel }: { propertyLabel?: string }) {
  return (
    <div style={{ display: "grid", gap: 4, minWidth: 0 }}>
      <p style={type.eyebrow}>{propertyLabel ?? "Resort group"}</p>
      <h2 style={type.screenTitle}>Wallet</h2>
    </div>
  );
}

function SignInCard({ propertyLabel }: { propertyLabel?: string }) {
  return (
    <Frame>
      <ScreenHeading propertyLabel={propertyLabel} />
      <div style={{ display: "grid", gap: space.sm, minWidth: 0 }}>
        <h3
          style={{
            ...type.sectionTitle,
            display: "flex",
            alignItems: "center",
            gap: space.sm,
            fontSize: 17,
          }}
        >
          <Icon name="lock" size={18} color={color.yellow} />
          Sign in to view your wallet
        </h3>
        <p style={{ ...type.body, fontSize: 14, color: color.ink600 }}>
          Points, tier progress and perks appear here once you sign in.
        </p>
      </div>
    </Frame>
  );
}

export function LoyaltyWidget(props: ShellScope = {}) {
  const [manageOpen, setManageOpen] = useState(false);

  const adminRole =
    props.role === "PROPERTY_ADMIN" || props.role === "GROUP_ADMIN" ? props.role : undefined;

  // The property list is public, so the earn-rate badge resolves even when the
  // shell already handed us a property id.
  const propertiesQuery = useQuery({
    queryKey: loyaltyQueryKeys.properties,
    queryFn: ({ signal }) => fetchProperties(signal),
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

  // The ladder is decoration inside the hero: `tierProgress` seeds the four
  // defaults while this is pending or failing, so the card never waits on it.
  const tiersQuery = useQuery({
    queryKey: loyaltyQueryKeys.tiers,
    queryFn: ({ signal }) => fetchLoyaltyTiers(signal),
    enabled: wallet != null,
    retry: 1,
  });

  if (walletQuery.isError) {
    if (isUnauthorized(walletQuery.error)) return <SignInCard propertyLabel={propertyLabel} />;
    return (
      <Frame>
        <ScreenHeading propertyLabel={propertyLabel} />
        <div style={{ display: "grid", gap: space.md, minWidth: 0 }}>
          <Notice tone="error" live>
            {describeError(walletQuery.error)}
          </Notice>
          <div>
            <ShadcnButton type="button" variant="ghost" onClick={() => void walletQuery.refetch()}>
              Retry
            </ShadcnButton>
          </div>
        </div>
      </Frame>
    );
  }

  if (!wallet) {
    return (
      <Frame>
        <ScreenHeading propertyLabel={propertyLabel} />
        <div aria-busy="true" style={{ display: "grid", gap: space.md, minWidth: 0 }}>
          <p role="status" style={srOnlyStyle}>
            Loading your wallet…
          </p>

          <div aria-hidden="true" style={{ display: "grid", gap: space.md, minWidth: 0 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: space.sm }}>
              <Skeleton width={104} height={10} />
              <Skeleton width={64} height={18} radius={999} />
            </div>
            <Skeleton width="56%" height={38} radius={10} />
            <Skeleton width="72%" height={10} />
            <Skeleton height={8} radius={999} />
            <Skeleton width="48%" height={9} />
          </div>

          <div aria-hidden="true" style={{ display: "grid", minWidth: 0 }}>
            {[0, 1, 2].map((index) => (
              <div
                key={index}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: space.md,
                  padding: "12px 0",
                  borderBottom: index === 2 ? "none" : `1px solid ${color.lineSoft}`,
                }}
              >
                <Skeleton width={18} height={18} radius={999} />
                <div style={{ display: "grid", gap: 6, flex: 1, minWidth: 0 }}>
                  <Skeleton width={`${44 + index * 9}%`} height={12} />
                  <Skeleton width="30%" height={9} />
                </div>
                <Skeleton width={88} height={36} radius={8} />
              </div>
            ))}
          </div>

          <div aria-hidden="true" style={{ display: "grid", minWidth: 0 }}>
            {[0, 1, 2, 3, 4].map((index) => (
              <div
                key={index}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: space.md,
                  minHeight: 48,
                  padding: "10px 0",
                  borderBottom: index === 4 ? "none" : `1px solid ${color.lineSoft}`,
                }}
              >
                <Skeleton width={20} height={20} radius={999} />
                <div style={{ display: "grid", gap: 6, flex: 1, minWidth: 0 }}>
                  <Skeleton width={`${48 + index * 7}%`} height={10} />
                  <Skeleton width="34%" height={8} />
                </div>
                <Skeleton width={62} height={12} />
              </div>
            ))}
          </div>
        </div>
      </Frame>
    );
  }

  return (
    <Frame>
      <header
        style={{
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "space-between",
          gap: space.md,
          flexWrap: "wrap",
        }}
      >
        <ScreenHeading propertyLabel={propertyLabel} />
        {adminRole ? (
          <ShadcnButton
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setManageOpen(true)}
            aria-haspopup="dialog"
          >
            <Icon name="sliders" size={16} />
            Manage
          </ShadcnButton>
        ) : null}
      </header>

      <WalletCard
        wallet={wallet}
        tiers={tiersQuery.data}
        property={scopedProperty}
        propertyName={propertyLabel}
      />

      <PerksPanel
        perks={perksQuery.data ?? []}
        walletPoints={wallet.points}
        isLoading={perksQuery.isPending}
        errorText={perksQuery.isError ? describeError(perksQuery.error) : null}
      />

      <LedgerList
        entries={ledgerQuery.data ?? []}
        isLoading={ledgerQuery.isPending}
        errorText={ledgerQuery.isError ? describeError(ledgerQuery.error) : null}
      />

      {adminRole ? (
        <ManageSheet
          open={manageOpen}
          onClose={() => setManageOpen(false)}
          role={adminRole}
          propertyId={propertyId}
          property={scopedProperty}
          properties={propertiesQuery.data ?? []}
          accountId={props.accountId}
        />
      ) : null}
    </Frame>
  );
}
