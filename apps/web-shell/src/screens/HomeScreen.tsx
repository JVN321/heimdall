import { useQuery } from "@tanstack/react-query";

import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Icon,
  Progress,
  ShadcnButton as Button,
  SkeletonCard,
  color,
  font,
  typeScale,
} from "@resort/ui";

import type { Account, Property } from "../lib/auth.js";
import { fetchHomeSummary, homeQueryKey, nextReservation, tierProgress } from "../lib/home.js";
import type { TabId } from "../shell/nav.js";
import { LoadingRegion } from "../components/Skeletons.js";
import { coinsPerDollarLabel, occupancyLabel, offerBadgeLabel } from "./shared.js";

const LOCALE = "en-IN";
const DEFAULT_TIMEZONE = "Asia/Kolkata";

const pointsFormat = new Intl.NumberFormat(LOCALE);
const moneyFormat = new Intl.NumberFormat(LOCALE, {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 5) return "Good evening";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function whenLabel(iso: string, timeZone: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(LOCALE, {
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  });
}

export function HomeScreen({
  account,
  property,
  onNavigate,
  onOpenProperty,
}: {
  account: Account;
  property: Property | null;
  onNavigate: (tab: TabId) => void;
  onOpenProperty: () => void;
}) {
  const firstName = account.displayName.split(" ")[0] ?? account.displayName;
  const propertyId = property?.id ?? null;

  const homeQuery = useQuery({
    queryKey: homeQueryKey(propertyId ?? "none"),
    queryFn: () => fetchHomeSummary(propertyId ?? ""),
    enabled: propertyId !== null,
    staleTime: 30_000,
  });

  const summary = homeQuery.data;
  const progress = summary ? tierProgress(summary.wallet.tierCredits) : null;
  const next = summary ? nextReservation(summary.reservations, summary.shows) : null;
  const offer = property ? offerBadgeLabel(property) : null;
  const limits = summary?.limits ?? null;
  const spent = limits?.spentTodayCents ?? 0;
  const cap = limits?.dailyCapCents ?? null;
  const ratio = cap === null || cap === 0 ? 0 : spent / cap;
  const limitsTone =
    limits?.locked || (cap !== null && spent >= cap) ? "red" : ratio >= 0.8 ? "yellow" : "blue";

  return (
    <div className="hd-grid">
      <header style={{ display: "grid", gap: 1 }}>
        <p style={typeScale.eyebrow}>
          {property ? `Member · ${property.name}` : "Member"}
        </p>
        <h1 style={{ ...typeScale.screenTitle, fontSize: "clamp(20px, 5.4vw, 26px)" }}>
          {greeting()}, {firstName}.
        </h1>
      </header>

      {homeQuery.isPending && propertyId !== null ? (
        <LoadingRegion label="Loading your summary" style={{ display: "grid", gap: 10 }}>
          <SkeletonCard lines={2} titleHeight={18} />
          <div className="hd-split hd-home-pair">
            <SkeletonCard lines={3} />
            <SkeletonCard lines={3} />
          </div>
        </LoadingRegion>
      ) : null}

      {homeQuery.isError ? (
        <Card tone="red">
          <CardContent style={{ display: "grid", gap: 8 }}>
            <p style={{ margin: 0, fontWeight: 700 }}>Your summary did not load.</p>
            <p style={{ ...typeScale.meta }}>The tabs still work while the server reconnects.</p>
            <Button
              variant="ghost"
              size="sm"
              style={{ justifySelf: "start" }}
              onClick={() => void homeQuery.refetch()}
            >
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {summary ? (
        <>
          <Card>
            <CardContent style={{ display: "grid", gap: 8 }}>
              <div
                className="hd-row hd-home-hero"
                style={{ justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap" }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                    <p style={typeScale.eyebrow}>Points balance</p>
                    <Badge variant="default">{summary.wallet.tier}</Badge>
                  </div>
                  <p className="hd-tabular" style={{ ...typeScale.heroNumber, marginTop: 2 }}>
                    {pointsFormat.format(summary.wallet.points)}
                    <span style={{ fontSize: 15, fontWeight: 600, marginLeft: 5, letterSpacing: 0 }}>
                      pts
                    </span>
                  </p>
                </div>
                <Button variant="primary" size="sm" onClick={() => onNavigate("wallet")}>
                  <Icon name="wallet" size={14} />
                  Open wallet
                </Button>
              </div>

              {progress ? (
                <div style={{ display: "grid", gap: 4 }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                      fontSize: 11.5,
                      color: color.ink600,
                    }}
                  >
                    <span>{progress.nextTier ? `Toward ${progress.nextTier}` : "Top tier"}</span>
                    <span className="hd-tabular">
                      {progress.nextTier
                        ? `${pointsFormat.format(progress.remainingToNext)} pts to go`
                        : "Highest tier"}
                    </span>
                  </div>
                  <Progress value={progress.progressPct / 100} tone="orange" />
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card tone="orange">
            <CardContent style={{ display: "grid", gap: 6 }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  flexWrap: "wrap",
                }}
              >
                <div>
                  <p style={typeScale.eyebrow}>Casino earn rate</p>
                  <p
                    className="hd-tabular"
                    style={{
                      margin: "2px 0 0",
                      fontFamily: font.display,
                      fontSize: "clamp(22px, 6vw, 30px)",
                      fontWeight: 600,
                      letterSpacing: "-0.03em",
                    }}
                  >
                    {coinsPerDollarLabel(property?.effectiveCoinsPerDollar ?? 0)}
                  </p>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                  {offer ? <Badge variant="orange">{offer}</Badge> : null}
                  <Badge variant="quiet">{occupancyLabel(property?.occupancyPct ?? null)} occ.</Badge>
                  <Button variant="ghost" size="sm" onClick={onOpenProperty}>
                    <Icon name="building" size={14} />
                    Property
                  </Button>
                </div>
              </div>
              <p style={{ ...typeScale.meta }}>
                Room, dining, shows, spa and tables at {property?.name ?? "your property"}. Gaming is
                excluded.
              </p>
            </CardContent>
          </Card>

          <div className="hd-split hd-home-pair">
            <Card tone={next ? "blue" : "plain"} aria-live="polite">
              <CardContent style={{ display: "grid", gap: 6, height: "100%", alignContent: "space-between" }}>
                <div style={{ display: "grid", gap: 4 }}>
                  <p style={typeScale.eyebrow}>Next booking</p>
                  {next ? (
                    <>
                      <p style={{ ...typeScale.sectionTitle, fontSize: 16 }}>{next.show.title}</p>
                      <p style={{ ...typeScale.meta, color: color.ink600 }}>
                        {whenLabel(
                          next.show.startsAt,
                          property?.timezone ?? DEFAULT_TIMEZONE,
                        )}{" "}
                        · {next.reservation.seats}{" "}
                        {next.reservation.seats === 1 ? "seat" : "seats"} ·{" "}
                        {moneyFormat.format(next.reservation.amountCents / 100)}
                      </p>
                    </>
                  ) : (
                    <>
                      <p style={{ ...typeScale.sectionTitle, fontSize: 16 }}>Nothing booked yet</p>
                      <p style={{ ...typeScale.meta, color: color.ink600 }}>
                        Shows, dining and cabanas open.
                      </p>
                    </>
                  )}
                </div>
                <div className="hd-actions">
                  <Button
                    size="sm"
                    variant={next ? "secondary" : "primary"}
                    onClick={() => onNavigate("book")}
                  >
                    <Icon name={next ? "eye" : "ticket"} size={14} />
                    {next ? "Show pass" : "Browse"}
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader style={{ paddingBottom: 0 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                  <CardTitle style={{ fontSize: 15 }}>Limits</CardTitle>
                  <Badge
                    variant={
                      limits?.locked
                        ? "red"
                        : cap !== null && ratio >= 1
                          ? "red"
                          : limitsTone === "yellow"
                            ? "yellow"
                            : "green"
                    }
                  >
                    {limits?.locked
                      ? "Locked"
                      : cap === null
                        ? "No cap"
                        : ratio >= 1
                          ? "Cap reached"
                          : "Active"}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent style={{ display: "grid", gap: 6, paddingTop: 6 }}>
                <p style={{ ...typeScale.sectionTitle, fontSize: 16 }}>
                  {cap === null
                    ? "No daily cap set"
                    : `${moneyFormat.format(Math.max(0, cap - spent) / 100)} left today`}
                </p>
                {cap !== null ? (
                  <Progress
                    value={ratio}
                    tone={limitsTone}
                  />
                ) : (
                  <p style={{ ...typeScale.meta }}>
                    Daily cap across every property.
                  </p>
                )}
                {cap !== null ? (
                  <p style={{ ...typeScale.meta }}>
                    {moneyFormat.format(spent / 100)} of {moneyFormat.format(cap / 100)} today.
                  </p>
                ) : null}
                <div className="hd-actions">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onNavigate("limits")}
                    style={{ width: "100%" }}
                  >
                    <Icon name="shield" size={14} />
                    Review limits
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </>
      ) : null}
    </div>
  );
}
