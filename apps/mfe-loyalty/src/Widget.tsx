import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";

import { Button, Card, Icon, Sheet } from "@resort/ui";
import type { IconName } from "@resort/ui";

import { LedgerList } from "./components/LedgerList.js";
import { ManageSheet } from "./components/ManageSheet.js";
import { Notice } from "./components/Notice.js";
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
import { color, font, rootStyle, space, type } from "./theme.js";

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
      <Card padding={space.lg} style={{ display: "grid", gap: space.md }}>
        <div style={{ display: "flex", alignItems: "center", gap: space.sm }}>
          <Icon name="lock" size={20} />
          <h3 style={{ margin: 0, fontFamily: font.body, fontSize: 16, fontWeight: 600 }}>
            Sign in to view your wallet
          </h3>
        </div>
        <p style={{ ...type.body, fontSize: 14 }}>
          Points, tier progress and perks appear here once you sign in from the shell header.
        </p>
      </Card>
    </Frame>
  );
}

function InfoRow({
  icon,
  title,
  children,
}: {
  icon: IconName;
  title: string;
  children: ReactNode;
}) {
  return (
    <div style={{ display: "flex", gap: space.md, alignItems: "flex-start" }}>
      <Icon name={icon} size={20} style={{ marginTop: 1 }} />
      <div style={{ display: "grid", gap: 2, minWidth: 0 }}>
        <strong style={{ fontFamily: font.body, fontSize: 14, fontWeight: 600 }}>{title}</strong>
        <p style={{ ...type.meta, fontSize: 13, color: color.ink600 }}>{children}</p>
      </div>
    </div>
  );
}

/** Explainer lives in a sheet: docs/12 §10.2 keeps body copy off the landing view. */
function HowPointsWork({
  open,
  onClose,
  walletVersion,
}: {
  open: boolean;
  onClose: () => void;
  walletVersion: number;
}) {
  return (
    <Sheet open={open} title="How points work" onClose={onClose}>
      <InfoRow icon="wallet" title="Points">
        Earned on stays, dining, shows, table play and spa. Spend them on perks at any property.
      </InfoRow>
      <InfoRow icon="clock" title="Tier credits">
        Rolling 12 months. More credits hold a higher tier, and every tier earns a bonus.
      </InfoRow>
      <InfoRow icon="spark" title="Demand boost">
        A quiet property pays more on ROOM, DINING, SHOW, TABLE and SPA. Gaming is never boosted.
      </InfoRow>
      <InfoRow icon="check" title="One ledger">
        Every change is written once, in order. This wallet is version {walletVersion}.
      </InfoRow>
    </Sheet>
  );
}

export function LoyaltyWidget(props: ShellScope = {}) {
  const [infoOpen, setInfoOpen] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);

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
        <ScreenHeading propertyLabel={propertyLabel} />
        <Card padding={space.lg} style={{ display: "grid", gap: space.md }}>
          <Notice tone="error" live>
            {describeError(walletQuery.error)}
          </Notice>
          <div>
            <Button type="button" variant="ghost" onClick={() => void walletQuery.refetch()}>
              Retry
            </Button>
          </div>
        </Card>
      </Frame>
    );
  }

  if (!wallet) {
    return (
      <Frame>
        <ScreenHeading propertyLabel={propertyLabel} />
        <Card padding={space.lg} style={{ display: "grid", gap: space.md }}>
          <p
            role="status"
            style={{
              margin: 0,
              display: "flex",
              alignItems: "center",
              gap: space.sm,
              fontFamily: font.body,
              fontSize: 14,
              color: color.ink600,
            }}
          >
            <Icon name="clock" size={18} color={color.ink400} />
            Loading your wallet…
          </p>
          <div aria-hidden="true" style={{ display: "grid", gap: space.sm }}>
            <div
              style={{
                height: 10,
                borderRadius: 999,
                background: "linear-gradient(90deg, rgba(255,255,255,0.10), rgba(255,255,255,0.035))",
              }}
            />
            <div
              style={{
                height: 10,
                width: "58%",
                borderRadius: 999,
                background: "linear-gradient(90deg, rgba(255,255,255,0.10), rgba(255,255,255,0.035))",
              }}
            />
          </div>
        </Card>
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
        <div style={{ display: "flex", alignItems: "center", gap: space.sm, flexWrap: "wrap" }}>
          {adminRole ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setManageOpen(true)}
              aria-haspopup="dialog"
              style={{ minHeight: 48 }}
            >
              <Icon name="sliders" size={16} />
              Manage
            </Button>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setInfoOpen(true)}
            aria-haspopup="dialog"
            style={{ minHeight: 48 }}
          >
            <Icon name="wallet" size={16} />
            How points work
          </Button>
        </div>
      </header>

      <WalletCard wallet={wallet} propertyName={propertyLabel} />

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

      <HowPointsWork
        open={infoOpen}
        onClose={() => setInfoOpen(false)}
        walletVersion={wallet.version}
      />
    </Frame>
  );
}
