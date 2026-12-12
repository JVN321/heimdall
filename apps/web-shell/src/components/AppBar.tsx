import { BrandMark, Icon, ThemeToggle, border, color, font, radius, shadow } from "@resort/ui";

import type { Account, Property } from "../lib/auth.js";
import type { LiveConnection } from "../lib/events.js";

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

export function AppBar({
  account,
  property,
  connection,
  title,
  onOpenAccount,
  onOpenProperty,
}: {
  account: Account;
  property: Property | null;
  connection: LiveConnection;
  title?: string;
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
          <button
            type="button"
            onClick={onOpenProperty}
            aria-label={`Property: ${property?.name ?? "none"}. Change property`}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              maxWidth: 176,
              minHeight: 44,
              padding: "0 10px",
              border: border.glass,
              borderRadius: radius.soft,
              background: "var(--hd-glass)",
              backdropFilter: "blur(16px) saturate(140%)",
              WebkitBackdropFilter: "blur(16px) saturate(140%)",
              color: color.ink900,
              fontFamily: font.body,
              fontSize: 12,
              fontWeight: 600,
              cursor: "pointer",
              overflow: "hidden",
            }}
          >
            <Icon name="calendar" size={15} />
            <span
              style={{
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {property?.name ?? "Property"}
            </span>
            {property?.occupancyPct != null ? (
              <span style={{ color: color.ink400, flexShrink: 0 }}>{property.occupancyPct}%</span>
            ) : null}
          </button>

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
              border: border.glass,
              borderRadius: radius.soft,
              background: "var(--hd-glass)",
              color: color.goldBright,
              fontFamily: font.display,
              fontWeight: 600,
              fontSize: 15,
              cursor: "pointer",
              boxShadow: shadow.pressed,
            }}
          >
            {account.displayName.slice(0, 1).toUpperCase()}
          </button>
        </div>
      </div>
    </header>
  );
}
