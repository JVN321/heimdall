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
  SkeletonCard,
  color,
  font,
} from "@resort/ui";

import {
  adminQueryKeys,
  fetchAuditLogs,
  fetchPropertyEarnings,
  setOccupancy,
} from "../lib/admin.js";
import { shellQueryKeys, type Property } from "../lib/auth.js";
import { describeError } from "../lib/graphql.js";
import {
  KpiSkeleton,
  LoadingRegion,
  RowSkeletons,
  SplitSkeleton,
} from "../components/Skeletons.js";
import {
  EmptyRow,
  Kpi,
  PageHeader,
  coinsPerDollarLabel,
  moneyLabel,
  occupancyLabel,
  offerBadgeLabel,
  pointsLabel,
  ratioLabel,
  whenLabel,
} from "./shared.js";

const KIND_LABEL: Record<string, string> = {
  SHOW: "Shows",
  DINING: "Dining",
  CABANA: "Cabanas",
  TABLE: "Tables",
};

/**
 * Inline occupancy override. `property_metrics` drives every boost quote, so an
 * operator raising the floor number changes what guests earn within one frame —
 * the audience on this screen is the person who makes that call.
 */
function OccupancyForm({ property }: { property: Property }) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState(
    property.occupancyPct === null ? "" : String(property.occupancyPct),
  );

  const mutation = useMutation({
    mutationFn: setOccupancy,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: shellQueryKeys.properties });
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.propertyEarnings(property.id),
      });
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.auditLogs(property.id),
      });
    },
  });

  const parsed = Number(draft);
  const valid = draft.trim().length > 0 && Number.isFinite(parsed) && parsed >= 0 && parsed <= 100;

  return (
    <div style={{ display: "grid", gap: 8 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
        <p style={{ margin: 0, fontSize: 12.5, color: color.ink600 }}>
          Occupancy {occupancyLabel(property.occupancyPct)}
        </p>
        <Badge variant="orange">{coinsPerDollarLabel(property.effectiveCoinsPerDollar)}</Badge>
      </div>
      <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Label htmlFor="dashboard-occupancy">Occupancy %</Label>
          <Input
            id="dashboard-occupancy"
            type="number"
            inputMode="decimal"
            min={0}
            max={100}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="0–100"
          />
        </div>
        <Button
          variant="secondary"
          disabled={!valid || mutation.isPending || parsed === property.occupancyPct}
          onClick={() => mutation.mutate({ propertyId: property.id, occupancyPct: parsed })}
        >
          {mutation.isPending ? "Saving…" : "Update"}
        </Button>
      </div>
      {mutation.isError ? (
        <p role="alert" style={{ margin: 0, fontSize: 12, color: color.red }}>
          {describeError(mutation.error)}
        </p>
      ) : null}
      {mutation.isSuccess ? (
        <p role="status" style={{ margin: 0, fontSize: 12, color: color.green }}>
          Occupancy updated.
        </p>
      ) : null}
    </div>
  );
}

export function PropertyDashboardScreen({ property }: { property: Property | null }) {
  const propertyId = property?.id ?? null;

  const earningsQuery = useQuery({
    queryKey: adminQueryKeys.propertyEarnings(propertyId ?? "none"),
    queryFn: () => fetchPropertyEarnings(propertyId),
    enabled: propertyId !== null,
    staleTime: 20_000,
  });

  const activityQuery = useQuery({
    queryKey: adminQueryKeys.auditLogs(propertyId ?? "none"),
    queryFn: () => fetchAuditLogs(propertyId, 8),
    enabled: propertyId !== null,
    staleTime: 20_000,
  });

  const earnings = earningsQuery.data;
  const revenueByKind = (earnings?.revenueByKind ?? []).filter((row) => row.revenueCents > 0);
  const topKind = revenueByKind.reduce((max, row) => Math.max(max, row.revenueCents), 0);
  const offer = property ? offerBadgeLabel(property) : null;

  return (
    <div className="hd-grid">
      <PageHeader
        eyebrow="Property dashboard"
        title={property?.name ?? "Dashboard"}
        description={property ? `${property.timezone} · ${property.currency}` : undefined}
        actions={
          property ? (
            <>
              <Badge variant={property.status === "ACTIVE" ? "success" : "yellow"}>
                {property.status === "ACTIVE"
                  ? "Active"
                  : property.status === "PAUSED"
                    ? "Paused"
                    : "Archived"}
              </Badge>
              {offer ? <Badge variant="orange">{offer}</Badge> : null}
            </>
          ) : null
        }
      />

      {propertyId === null ? (
        <Card>
          <CardContent>
            <EmptyRow>Select a property to see earnings.</EmptyRow>
          </CardContent>
        </Card>
      ) : null}

      {earningsQuery.isPending && propertyId !== null ? (
        <LoadingRegion label="Loading earnings" style={{ display: "grid", gap: 12 }}>
          <KpiSkeleton count={5} />
          <SplitSkeleton />
          <SkeletonCard lines={2} titleHeight={12} />
        </LoadingRegion>
      ) : null}

      {earningsQuery.isError ? (
        <Card tone="red">
          <CardContent style={{ display: "grid", gap: 8 }}>
            <p style={{ margin: 0, fontWeight: 700 }}>Earnings did not load.</p>
            <p style={{ margin: 0, fontSize: 13, color: color.ink600 }}>
              {describeError(earningsQuery.error)}
            </p>
            <Button
              variant="secondary"
              size="sm"
              style={{ justifySelf: "start" }}
              onClick={() => void earningsQuery.refetch()}
            >
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {earnings ? (
        <>
          <div className="hd-kpi-grid">
            <Kpi label="Gross revenue" value={moneyLabel(earnings.grossRevenueCents)} hint="All bookings" />
            <Kpi
              label="Checked-in revenue"
              value={moneyLabel(earnings.checkedInRevenueCents)}
              hint={`${pointsLabel(earnings.checkedInCount)} ${earnings.checkedInCount === 1 ? "guest" : "guests"}`}
            />
            <Kpi label="Bookings" value={pointsLabel(earnings.totalBookings)} hint="Confirmed and held" />
            <Kpi label="Points issued" value={pointsLabel(earnings.pointsIssued)} hint="Across all visits" />
            <Kpi
              wide
              label="Active staff"
              value={pointsLabel(earnings.activeStaffCount)}
              hint={`${pointsLabel(earnings.upcomingEventsCount)} upcoming events`}
            />
          </div>

          <div className="hd-split">
            <Card>
              <CardHeader>
                <CardTitle>Revenue by venue</CardTitle>
              </CardHeader>
              <CardContent style={{ display: "grid", gap: 12 }}>
                {revenueByKind.length === 0 ? (
                  <EmptyRow>No venue revenue recorded yet.</EmptyRow>
                ) : (
                  revenueByKind.map((row) => (
                    <div key={row.kind} style={{ display: "grid", gap: 5 }}>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 10,
                          fontSize: 13,
                        }}
                      >
                        <span style={{ fontWeight: 600 }}>{KIND_LABEL[row.kind] ?? row.kind}</span>
                        <span className="hd-tabular" style={{ color: color.ink600 }}>
                          {moneyLabel(row.revenueCents)} · {pointsLabel(row.bookings)} {row.bookings === 1 ? "booking" : "bookings"}
                        </span>
                      </div>
                      <Progress
                        value={topKind === 0 ? 0 : row.revenueCents / topKind}
                        height={9}
                      />
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Earn rate</CardTitle>
              </CardHeader>
              <CardContent style={{ display: "grid", gap: 12 }}>
                <div style={{ display: "grid", gap: 2 }}>
                  <p style={{ margin: 0, fontSize: 11, letterSpacing: "0.12em", textTransform: "uppercase", color: color.ink400 }}>
                    Effective rate
                  </p>
                  <p
                    className="hd-tabular"
                    style={{
                      margin: 0,
                      fontFamily: font.display,
                      fontSize: 30,
                      fontWeight: 600,
                      letterSpacing: "-0.03em",
                    }}
                  >
                    {coinsPerDollarLabel(property?.effectiveCoinsPerDollar ?? 0)}
                  </p>
                  <p style={{ margin: 0, fontSize: 12, color: color.ink400 }}>
                    {ratioLabel(property?.baseCoinsPerDollar ?? 0)} base ·{" "}
                    {ratioLabel(property?.boostMultiplier ?? 1)}× boost
                  </p>
                </div>

                <Separator />

                {property ? <OccupancyForm property={property} /> : null}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Recent activity</CardTitle>
            </CardHeader>
            <CardContent style={{ paddingTop: 0 }}>
              {activityQuery.isPending ? <RowSkeletons rows={3} lines={1} /> : null}
              {activityQuery.isError ? (
                <EmptyRow>Activity is unavailable right now.</EmptyRow>
              ) : null}
              {activityQuery.data && activityQuery.data.length === 0 ? (
                <EmptyRow>No activity yet.</EmptyRow>
              ) : null}
              <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 0 }}>
                {activityQuery.data?.map((entry) => (
                  <li
                    key={entry.id}
                    style={{
                      display: "flex",
                      alignItems: "baseline",
                      justifyContent: "space-between",
                      gap: 12,
                      padding: "9px 0",
                      borderBottom: "1px solid var(--hd-hairline)",
                      fontSize: 13,
                    }}
                  >
                    <span style={{ minWidth: 0 }}>
                      <span style={{ display: "block", fontWeight: 600 }}>{entry.summary}</span>
                      <span style={{ display: "block", fontSize: 11.5, color: color.ink400 }}>
                        {entry.eventType}
                      </span>
                    </span>
                    <span
                      className="hd-tabular"
                      style={{ color: color.ink400, fontSize: 11.5, whiteSpace: "nowrap" }}
                    >
                      {whenLabel(entry.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
