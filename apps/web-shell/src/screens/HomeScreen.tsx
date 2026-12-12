import { useQuery } from "@tanstack/react-query";

import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Icon,
  Progress,
  Separator,
  ShadcnButton as Button,
  color,
  font,
  typeScale,
} from "@resort/ui";

import type { Account, Property } from "../lib/auth.js";
import { fetchHomeSummary, homeQueryKey, nextReservation, tierProgress } from "../lib/home.js";
import type { TabId } from "../shell/nav.js";
import { coinsPerDollarLabel, occupancyLabel, offerBadgeLabel } from "./shared.js";

const pointsFormat = new Intl.NumberFormat("en-US");
const moneyFormat = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function whenLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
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
    <div className="hd-grid" style={{ paddingTop: 4 }}>
      <header style={{ display: "grid", gap: 2 }}>
        <p style={typeScale.eyebrow}>
          {property ? `Member · ${property.name}` : "Member"}
        </p>
        <h1 style={{ ...typeScale.screenTitle, fontSize: 26 }}>
          {greeting()}, {firstName}.
        </h1>
      </header>

      {homeQuery.isPending && propertyId !== null ? (
        <Card>
          <CardContent>
            <p style={{ ...typeScale.meta, margin: 0 }}>Reading your account…</p>
          </CardContent>
        </Card>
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
            <CardContent style={{ display: "grid", gap: 10 }}>
              <div className="hd-row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
                <div>
                  <p style={typeScale.eyebrow}>Points balance</p>
                  <p className="hd-tabular" style={{ ...typeScale.heroNumber, marginTop: 4 }}>
                    {pointsFormat.format(summary.wallet.points)}
                    <span style={{ fontSize: 16, fontWeight: 600, marginLeft: 6, letterSpacing: 0 }}>
                      pts
                    </span>
                  </p>
                </div>
                <Badge variant="default">{summary.wallet.tier}</Badge>
              </div>

              {progress ? (
                <div style={{ display: "grid", gap: 5 }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                      fontSize: 12,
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

              <Separator />

              <div className="hd-actions">
                <Button variant="primary" size="sm" onClick={() => onNavigate("wallet")}>
                  <Icon name="wallet" size={16} />
                  Open wallet
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card tone="orange">
            <CardContent style={{ display: "grid", gap: 10 }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "baseline",
                  justifyContent: "space-between",
                  gap: 10,
                }}
              >
                <div>
                  <p style={typeScale.eyebrow}>Casino earn rate</p>
                  <p
                    className="hd-tabular"
                    style={{
                      margin: "3px 0 0",
                      fontFamily: font.display,
                      fontSize: 30,
                      fontWeight: 600,
                      letterSpacing: "-0.03em",
                    }}
                  >
                    {coinsPerDollarLabel(property?.effectiveCoinsPerDollar ?? 0)}
                  </p>
                </div>
                {offer ? <Badge variant="orange">{offer}</Badge> : null}
              </div>
              <p style={{ ...typeScale.meta }}>
                Room, dining, shows, spa and tables at {property?.name ?? "your property"}. Gaming is
                excluded.
              </p>
              <div className="hd-actions">
                <Badge variant="quiet">{occupancyLabel(property?.occupancyPct ?? null)} occupancy</Badge>
                <Button variant="ghost" size="sm" onClick={onOpenProperty}>
                  <Icon name="building" size={16} />
                  Change property
                </Button>
              </div>
            </CardContent>
          </Card>

          <div className="hd-split">
            <Card tone={next ? "blue" : "plain"} aria-live="polite">
              <CardContent style={{ display: "grid", gap: 8 }}>
                <p style={typeScale.eyebrow}>Next booking</p>
                {next ? (
                  <>
                    <p style={{ ...typeScale.sectionTitle, fontSize: 19 }}>{next.show.title}</p>
                    <p style={{ ...typeScale.meta, color: color.ink600 }}>
                      {whenLabel(next.show.startsAt)} · {next.reservation.seats}{" "}
                      {next.reservation.seats === 1 ? "seat" : "seats"} ·{" "}
                      {moneyFormat.format(next.reservation.amountCents / 100)}
                    </p>
                    <div className="hd-actions" style={{ marginTop: 4 }}>
                      <Button size="sm" variant="secondary" onClick={() => onNavigate("book")}>
                        <Icon name="eye" size={16} />
                        Show pass
                      </Button>
                    </div>
                  </>
                ) : (
                  <>
                    <p style={{ ...typeScale.sectionTitle, fontSize: 19 }}>Nothing booked yet</p>
                    <p style={{ ...typeScale.meta, color: color.ink600 }}>
                      Shows, dining and cabanas are open.
                    </p>
                    <div className="hd-actions" style={{ marginTop: 4 }}>
                      <Button size="sm" variant="primary" onClick={() => onNavigate("book")}>
                        <Icon name="ticket" size={16} />
                        Browse tonight
                      </Button>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <CardTitle style={{ fontSize: 16 }}>Play limits</CardTitle>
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
              <CardContent style={{ display: "grid", gap: 10 }}>
                <p style={{ ...typeScale.sectionTitle, fontSize: 19 }}>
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
                    A daily cap and a session reminder apply at every property.
                  </p>
                )}
                {cap !== null ? (
                  <p style={{ ...typeScale.meta }}>
                    {moneyFormat.format(spent / 100)} of {moneyFormat.format(cap / 100)} spent today.
                  </p>
                ) : null}
                <div className="hd-actions">
                  <Button variant="ghost" size="sm" onClick={() => onNavigate("limits")}>
                    <Icon name="shield" size={16} />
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
