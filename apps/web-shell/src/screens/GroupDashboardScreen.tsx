import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Progress,
  Separator,
  ShadcnButton as Button,
  color,
  font,
} from "@resort/ui";

import {
  adminQueryKeys,
  fetchGroupDashboard,
  setPropertyCoinsOffer,
  type PropertyDashboard,
} from "../lib/admin.js";
import { shellQueryKeys, type Property } from "../lib/auth.js";
import { describeError } from "../lib/graphql.js";
import { KpiSkeleton, LoadingRegion, RowSkeletons } from "../components/Skeletons.js";
import { EmptyRow, Kpi, PageHeader, coinsPerDollarLabel, moneyLabel, pointsLabel, ratioLabel } from "./shared.js";

/**
 * Coins-per-dollar override for one property. `setPropertyCoinsOffer` rewrites
 * the non-gaming earn rules and bumps `property_metrics.version`, so the quote
 * every guest sees changes on the next request.
 */
function BoostForm({
  property,
  onSaved,
}: {
  property: Property;
  onSaved: () => void;
}) {
  const queryClient = useQueryClient();
  const [coins, setCoins] = useState(String(property.baseCoinsPerDollar));
  const [boost, setBoost] = useState(String(property.boostMultiplier));
  const [offerTitle, setOfferTitle] = useState(property.offerTitle ?? "");

  const mutation = useMutation({
    mutationFn: setPropertyCoinsOffer,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: adminQueryKeys.groupDashboard });
      void queryClient.invalidateQueries({ queryKey: shellQueryKeys.properties });
      onSaved();
    },
  });

  const parsedCoins = Number(coins);
  const parsedBoost = Number(boost);
  const valid =
    Number.isFinite(parsedCoins) &&
    parsedCoins > 0 &&
    Number.isFinite(parsedBoost) &&
    parsedBoost >= 1 &&
    parsedBoost <= 3;

  return (
    <div style={{ display: "grid", gap: 8 }}>
      <div className="hd-form-grid">
        <div style={{ display: "grid", gap: 4 }}>
          <Label htmlFor={`boost-coins-${property.id}`}>Coins / ₹1</Label>
          <Input
            id={`boost-coins-${property.id}`}
            type="number"
            min={0.01}
            step="0.01"
            value={coins}
            onChange={(event) => setCoins(event.target.value)}
          />
        </div>
        <div style={{ display: "grid", gap: 4 }}>
          <Label htmlFor={`boost-multiplier-${property.id}`}>Boost ×</Label>
          <Input
            id={`boost-multiplier-${property.id}`}
            type="number"
            min={1}
            max={3}
            step="0.1"
            value={boost}
            onChange={(event) => setBoost(event.target.value)}
          />
        </div>
        <div style={{ display: "grid", gap: 4 }}>
          <Label htmlFor={`boost-title-${property.id}`}>Offer title</Label>
          <Input
            id={`boost-title-${property.id}`}
            value={offerTitle}
            onChange={(event) => setOfferTitle(event.target.value)}
            placeholder="Gold Rush"
          />
        </div>
        <Button
          variant="primary"
          disabled={!valid || mutation.isPending}
          onClick={() =>
            mutation.mutate({
              propertyId: property.id,
              coinsPerDollar: parsedCoins,
              boostMultiplier: parsedBoost,
              ...(offerTitle.trim().length > 0 ? { offerTitle: offerTitle.trim() } : {}),
            })
          }
        >
          {mutation.isPending ? "Applying…" : "Boost coins / ₹1"}
        </Button>
      </div>
      {mutation.isError ? (
        <p role="alert" style={{ margin: 0, fontSize: 12, color: color.red }}>
          {describeError(mutation.error)}
        </p>
      ) : null}
      {mutation.isSuccess ? (
        <p role="status" style={{ margin: 0, fontSize: 12, color: color.green }}>
          Offer applied.
        </p>
      ) : null}
    </div>
  );
}

function PropertyRow({
  row,
  maxRevenue,
  onSaved,
}: {
  row: PropertyDashboard;
  maxRevenue: number;
  onSaved: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const property = row.property;

  if (!property) {
    return (
      <li style={{ padding: "12px 0", borderBottom: "1px solid var(--hd-hairline)" }}>
        <EmptyRow>Property unavailable.</EmptyRow>
      </li>
    );
  }

  return (
    <li
      style={{
        display: "grid",
        gap: 10,
        padding: "14px 0",
        borderBottom: "1px solid var(--hd-hairline)",
      }}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <div style={{ display: "grid", gap: 2, minWidth: 0 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span style={{ fontWeight: 700, fontSize: 14.5 }}>{property.name}</span>
            {row.isLowRevenue ? <Badge variant="red">Low Revenue</Badge> : null}
            <Badge variant="orange">{coinsPerDollarLabel(property.effectiveCoinsPerDollar)}</Badge>
          </span>
          <span style={{ fontSize: 12, color: color.ink400 }}>
            {pointsLabel(row.bookings)} {row.bookings === 1 ? "booking" : "bookings"} · {pointsLabel(row.activeStaffCount)} {row.activeStaffCount === 1 ? "staff member" : "staff"} ·{" "}
            {pointsLabel(row.upcomingEventsCount)} upcoming events
          </span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ textAlign: "right" }}>
            <p
              className="hd-tabular"
              style={{
                margin: 0,
                fontFamily: font.display,
                fontSize: 18,
                fontWeight: 600,
                letterSpacing: "-0.02em",
              }}
            >
              {moneyLabel(row.revenueCents)}
            </p>
            <p style={{ margin: 0, fontSize: 11.5, color: color.ink400 }}>
              {ratioLabel(row.revenueSharePct)}% of group
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={() => setEditing((next) => !next)} style={{ flexShrink: 0 }}>
            {editing ? "Close" : "Boost coins / ₹1"}
          </Button>
        </div>
      </div>

      <Progress value={maxRevenue === 0 ? 0 : row.revenueCents / maxRevenue} height={8} />

      {editing ? <BoostForm property={property} onSaved={onSaved} /> : null}
    </li>
  );
}

export function GroupDashboardScreen({ onOpenProperties }: { onOpenProperties: () => void }) {
  const queryClient = useQueryClient();

  const dashboardQuery = useQuery({
    queryKey: adminQueryKeys.groupDashboard,
    queryFn: fetchGroupDashboard,
    staleTime: 20_000,
  });

  const dashboard = dashboardQuery.data;
  const rows = dashboard?.properties ?? [];
  const maxRevenue = rows.reduce((max, row) => Math.max(max, row.revenueCents), 0);

  const refresh = (): void => {
    void queryClient.invalidateQueries({ queryKey: adminQueryKeys.groupDashboard });
  };

  return (
    <div className="hd-grid">
      <PageHeader
        eyebrow="Group overview"
        title="Portfolio"
        description="Revenue, earn rate and staffing across every property."
        actions={
          <Button variant="secondary" size="sm" onClick={onOpenProperties}>
            Manage properties
          </Button>
        }
      />

      {dashboardQuery.isPending ? (
        <LoadingRegion label="Loading the group rollup" style={{ display: "grid", gap: 12 }}>
          <KpiSkeleton count={3} />
          <RowSkeletons rows={3} />
        </LoadingRegion>
      ) : null}

      {dashboardQuery.isError ? (
        <Card tone="red">
          <CardContent style={{ display: "grid", gap: 8 }}>
            <p style={{ margin: 0, fontWeight: 700 }}>The group rollup did not load.</p>
            <p style={{ margin: 0, fontSize: 13, color: color.ink600 }}>
              {describeError(dashboardQuery.error)}
            </p>
            <Button
              variant="secondary"
              size="sm"
              style={{ justifySelf: "start" }}
              onClick={() => void dashboardQuery.refetch()}
            >
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {dashboard ? (
        <>
          <div className="hd-kpi-grid">
            <Kpi
              label="Group revenue"
              value={moneyLabel(dashboard.totalRevenueCents)}
              hint={`${pointsLabel(dashboard.totalBookings)} ${dashboard.totalBookings === 1 ? "booking" : "bookings"}`}
            />
            <Kpi
              label="Average per property"
              value={moneyLabel(dashboard.averageRevenueCents)}
              hint={`${pointsLabel(dashboard.totalActiveProperties)} active properties`}
            />
            <Kpi
              wide
              label="Points issued"
              value={pointsLabel(dashboard.totalPointsIssued)}
              hint="All properties"
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Properties</CardTitle>
            </CardHeader>
            <CardContent style={{ paddingTop: 4 }}>
              <Separator />
              {rows.length === 0 ? <EmptyRow>No properties in this group.</EmptyRow> : null}
              <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
                {rows.map((row) => (
                  <PropertyRow
                    key={row.property?.id ?? String(rows.indexOf(row))}
                    row={row}
                    maxRevenue={maxRevenue}
                    onSaved={refresh}
                  />
                ))}
              </ul>
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
