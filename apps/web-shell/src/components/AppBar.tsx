import { Badge, BrandMark, Icon, ThemeToggle, color, font } from "@resort/ui";

import type { Account, Property } from "../lib/auth.js";
import type { LiveConnection } from "../lib/events.js";
import { coinsPerDollarLabel, occupancyLabel, offerBadgeLabel } from "../screens/shared.js";

function ConnectionLabel({ connection }: { connection: LiveConnection }) {
  const live = connection === "live";
  return (
    <span
      role="status"
      aria-live="polite"
      title={live ? "Receiving live resort updates" : "Reconnecting to the live feed"}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 5,
        fontSize: 10,
        fontWeight: 700,
        letterSpacing: "0.08em",
        textTransform: "uppercase",
        color: live ? color.green : color.ink400,
        whiteSpace: "nowrap",
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: 7,
          height: 7,
          background: live ? color.green : color.ink400,
          borderRadius: 999,
        }}
      />
      {live ? "Live" : connection === "reconnecting" ? "Offline" : "…"}
    </span>
  );
}

/**
 * The active property pill: name, effective coins per dollar and occupancy in
 * one control, plus the offer badge when a boost is live. It is the second way
 * into the property selector (the first is Home/Overview).
 */
function PropertyPill({
  property,
  canSwitch,
  onOpen,
}: {
  property: Property | null;
  canSwitch: boolean;
  onOpen: () => void;
}) {
  const offer = property ? offerBadgeLabel(property) : null;

  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={!canSwitch || property === null}
      aria-label={
        property
          ? `${property.name}: ${coinsPerDollarLabel(property.effectiveCoinsPerDollar)}. ${
              canSwitch ? "Change property" : "Scoped to your role"
            }`
          : "No property selected"
      }
      style={{
        display: "grid",
        gap: 2,
        maxWidth: 216,
        minHeight: 44,
        padding: "5px 10px",
        border: "1px solid var(--hd-line-soft)",
        borderRadius: 12,
        background: "var(--hd-glass)",
        backdropFilter: "blur(16px) saturate(140%)",
        WebkitBackdropFilter: "blur(16px) saturate(140%)",
        color: color.ink900,
        fontFamily: font.body,
        textAlign: "left",
        cursor: canSwitch && property ? "pointer" : "default",
        overflow: "hidden",
      }}
    >
      <span style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
        <Icon name="building" size={13} />
        <span
          style={{
            fontSize: 12,
            fontWeight: 700,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {property?.name ?? "Property"}
        </span>
      </span>
      <span
        className="hd-tabular"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          fontSize: 10.5,
          color: color.ink400,
          whiteSpace: "nowrap",
        }}
      >
        {property ? (
          <>
            <span style={{ color: color.goldBright, fontWeight: 700 }}>
              {coinsPerDollarLabel(property.effectiveCoinsPerDollar)}
            </span>
            <span>{occupancyLabel(property.occupancyPct)}</span>
            {offer ? <Badge variant="orange">{offer}</Badge> : null}
          </>
        ) : (
          <span>No property scope</span>
        )}
      </span>
    </button>
  );
}

export function AppBar({
  account,
  property,
  connection,
  title,
  canSwitchProperties,
  onOpenAccount,
  onOpenProperty,
}: {
  account: Account;
  property: Property | null;
  connection: LiveConnection;
  title?: string;
  canSwitchProperties: boolean;
  onOpenAccount: () => void;
  onOpenProperty: () => void;
}) {
  return (
    <header className="hd-appbar">
      <div className="hd-appbar-inner">
        <div style={{ display: "flex", alignItems: "center", gap: 9, minWidth: 0 }}>
          <BrandMark size={30} />
          {title ? (
            <span
              className="hd-hide-mobile"
              style={{
                fontFamily: font.display,
                fontSize: 15,
                fontWeight: 600,
                letterSpacing: "-0.01em",
                color: color.ink600,
                whiteSpace: "nowrap",
              }}
            >
              {title}
            </span>
          ) : null}
          <ConnectionLabel connection={connection} />
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <PropertyPill
            property={property}
            canSwitch={canSwitchProperties}
            onOpen={onOpenProperty}
          />

          <div className="hd-hide-mobile">
            <ThemeToggle compact />
          </div>

          <button
            type="button"
            onClick={onOpenAccount}
            aria-label={`Account: ${account.displayName}, ${account.role}`}
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              minWidth: 44,
              minHeight: 44,
              padding: "0 10px",
              border: "1px solid var(--hd-line-soft)",
              borderRadius: 12,
              background: "var(--hd-glass)",
              color: color.goldBright,
              fontFamily: font.display,
              fontWeight: 600,
              fontSize: 15,
              cursor: "pointer",
            }}
          >
            {account.displayName.slice(0, 1).toUpperCase()}
          </button>
        </div>
      </div>
    </header>
  );
}
