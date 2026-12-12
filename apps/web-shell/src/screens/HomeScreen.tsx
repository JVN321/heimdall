import { useQuery } from "@tanstack/react-query";

import { Button, Card, Icon, Pill, ProgressBar, border, color, glass, typeScale } from "@resort/ui";

import type { Account, AccountRole, Property } from "../lib/auth.js";
import { fetchHomeSummary, homeQueryKey, nextReservation, tierProgress } from "../lib/home.js";
import type { TabId } from "../shell/nav.js";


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

function roleLine(role: AccountRole, propertyName: string | null): string {
  switch (role) {
    case "STAFF":
      return `Front desk · ${propertyName ?? "assigned property"}`;
    case "PROPERTY_ADMIN":
      return `Operations · ${propertyName ?? "assigned property"}`;
    case "GROUP_ADMIN":
      return "Group operations";
    default:
      return propertyName ? `Member · ${propertyName}` : "Member";
  }
}

function boostFor(occupancyPct: number | null): { label: string; multiplier: string } | null {
  if (occupancyPct === null) return null;
  if (occupancyPct < 35) return { label: "Rescue", multiplier: "×3" };
  if (occupancyPct < 50) return { label: "Push", multiplier: "×2" };
  if (occupancyPct < 70) return { label: "Fill", multiplier: "×1.5" };
  return null;
}

export function HomeScreen({
  account,
  property,
  onNavigate,
}: {
  account: Account;
  property: Property | null;
  onNavigate: (tab: TabId) => void;
}) {
  const role = account.role;
  const isStaff = role === "STAFF";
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
  const boost = boostFor(property?.occupancyPct ?? null);
  const limits = summary?.limits ?? null;
  const spent = limits?.spentTodayCents ?? 0;
  const cap = limits?.dailyCapCents ?? null;
  const ratio = cap === null || cap === 0 ? 0 : spent / cap;
  const limitsTone = limits?.locked || (cap !== null && spent >= cap) ? "red" : ratio >= 0.8 ? "yellow" : "blue";

  return (
    <div className="hd-grid" style={{ paddingTop: 4 }}>
      <header style={{ display: "grid", gap: 2 }}>
        <p style={typeScale.eyebrow}>{roleLine(role, property?.name ?? null)}</p>
        <h1 style={{ ...typeScale.screenTitle, fontSize: 26 }}>
          {greeting()}, {firstName}.
        </h1>
      </header>

      {homeQuery.isPending && propertyId !== null ? (
        <Card>
          <p style={{ ...typeScale.meta, margin: 0 }}>Reading your account…</p>
        </Card>
      ) : null}

      {homeQuery.isError ? (
        <Card tone="red">
          <p style={{ margin: 0, fontWeight: 700 }}>Your summary did not load.</p>
          <p style={{ ...typeScale.meta, margin: "4px 0 10px" }}>
            The server may be restarting. The tabs still work.
          </p>
          <Button variant="ghost" size="sm" onClick={() => void homeQuery.refetch()}>
            Try again
          </Button>
        </Card>
      ) : null}

      {summary ? (
        <>
          <Card
            style={{
              display: "grid",
              gap: 10,
              border: border.structural,
              background: `radial-gradient(120% 150% at 100% 0%, var(--hd-yellow-wash), transparent 58%), ${glass.background}`,
            }}
          >
            <div className="hd-row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <p style={typeScale.eyebrow}>Points balance</p>
                <p className="hd-tabular" style={{ ...typeScale.heroNumber, marginTop: 2 }}>
                  {pointsFormat.format(summary.wallet.points)}
                  <span style={{ fontSize: 16, fontWeight: 600, marginLeft: 6, letterSpacing: 0 }}>
                    pts
                  </span>
                </p>
              </div>
              <Pill tone="ink">{summary.wallet.tier}</Pill>
            </div>

            {progress ? (
              <ProgressBar
                value={progress.progressPct / 100}
                tone="yellow"
                label={progress.nextTier ? `Toward ${progress.nextTier}` : "Top tier"}
                valueText={
                  progress.nextTier
                    ? `${pointsFormat.format(progress.remainingToNext)} pts to go`
                    : "Highest tier"
                }
              />
            ) : null}

            <div className="hd-actions">
              <Button variant="ghost" size="sm" onClick={() => onNavigate("wallet")}>
                <Icon name="wallet" size={16} />
                Open wallet
              </Button>
              {boost ? (
                <Pill tone="yellow">
                  <Icon name="spark" size={11} />
                  {boost.multiplier} {boost.label.toLowerCase()} · {property?.occupancyPct}%
                </Pill>
              ) : null}
            </div>
          </Card>

          <div className="hd-split">
            <Card
              tone={next ? "blue" : "plain"}
              style={{ display: "grid", gap: 8 }}
              aria-live="polite"
            >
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
                    <Button
                      size="sm"
                      variant={isStaff ? "ghost" : "primary"}
                      onClick={() => onNavigate(isStaff ? "desk" : "book")}
                    >
                      <Icon name="eye" size={16} />
                      Show pass
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <p style={{ ...typeScale.sectionTitle, fontSize: 19 }}>Nothing booked yet</p>
                  <p style={{ ...typeScale.meta, color: color.ink600 }}>
                    {boost
                      ? `Quiet floor tonight — bookings earn ${boost.multiplier}.`
                      : "Shows, dining and cabanas are open."}
                  </p>
                  <div className="hd-actions" style={{ marginTop: 4 }}>
                    <Button
                      size="sm"
                      variant={isStaff ? "ghost" : "primary"}
                      onClick={() => onNavigate("book")}
                    >
                      <Icon name="ticket" size={16} />
                      Browse tonight
                    </Button>
                  </div>
                </>
              )}
            </Card>

            <Card style={{ display: "grid", gap: 8 }}>
              <div className="hd-row" style={{ justifyContent: "space-between" }}>
                <p style={typeScale.eyebrow}>Play limits</p>
                <Pill tone={limitsTone === "red" ? "red" : limitsTone === "yellow" ? "yellow" : "green"}>
                  {limits?.locked ? "Locked" : cap === null ? "No cap" : ratio >= 1 ? "Cap reached" : "Active"}
                </Pill>
              </div>
              <p style={{ ...typeScale.sectionTitle, fontSize: 19 }}>
                {cap === null
                  ? "No daily cap set"
                  : `${moneyFormat.format(Math.max(0, cap - spent) / 100)} left today`}
              </p>
              {cap !== null ? (
                <ProgressBar
                  value={ratio}
                  tone={limitsTone}
                  label="Spent today"
                  valueText={`${moneyFormat.format(spent / 100)} of ${moneyFormat.format(cap / 100)}`}
                />
              ) : (
                <p style={{ ...typeScale.meta }}>
                  Set a cap and a session reminder. It applies at every property.
                </p>
              )}
              <div className="hd-actions" style={{ marginTop: 2 }}>
                <Button variant="ghost" size="sm" onClick={() => onNavigate("limits")}>
                  <Icon name="shield" size={16} />
                  Review limits
                </Button>
              </div>
            </Card>
          </div>

          {isStaff ? (
            <Card tone="yellow" style={{ display: "grid", gap: 8 }}>
              <p style={typeScale.eyebrow}>Front desk</p>
              <p style={{ ...typeScale.sectionTitle, fontSize: 19 }}>Scan a pass to check in</p>
              <div className="hd-actions">
                <Button onClick={() => onNavigate("desk")}>
                  <Icon name="scan" size={16} />
                  Open the desk
                </Button>
              </div>
            </Card>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
