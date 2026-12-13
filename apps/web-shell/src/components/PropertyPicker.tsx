import { Badge, Icon, Sheet, color, font } from "@resort/ui";

import type { Property } from "../lib/auth.js";
import { coinsPerDollarLabel, occupancyLabel, offerBadgeLabel } from "../screens/shared.js";

const STATUS_LABEL: Record<Property["status"], string> = {
  ACTIVE: "Active",
  PAUSED: "Paused",
  ARCHIVED: "Archived",
};

/**
 * Property/casino selector.
 *
 * Every row leads with the number a member actually cares about — the effective
 * coins-per-dollar rate — then the occupancy and any live offer, so switching
 * properties is a value decision instead of a name pick.
 */
export function PropertyPicker({
  open,
  onClose,
  properties,
  selectedPropertyId,
  canSwitch,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  properties: readonly Property[];
  selectedPropertyId: string | null;
  canSwitch: boolean;
  onSelect: (propertyId: string) => void;
}) {
  return (
    <Sheet open={open} title="Select property" onClose={onClose}>
      <p style={{ margin: 0, fontSize: 12, lineHeight: 1.5, color: color.ink600 }}>
        {canSwitch
          ? "Rates and offers follow the property you choose."
          : "Your role is scoped to this property."}
      </p>

      <div style={{ display: "grid" }}>
        {properties.map((property) => {
          const active = property.id === selectedPropertyId;
          const offer = offerBadgeLabel(property);
          return (
            <button
              key={property.id}
              type="button"
              disabled={!canSwitch}
              aria-pressed={active}
              onClick={() => onSelect(property.id)}
              style={{
                display: "grid",
                gap: 6,
                width: "100%",
                minHeight: 56,
                padding: "12px 14px 12px 16px",
                border: "none",
                borderBottom: "1px solid var(--hd-hairline)",
                borderLeft: active
                  ? "3px solid var(--hd-accent)"
                  : "3px solid transparent",
                borderRadius: 0,
                background: "transparent",
                color: color.ink900,
                fontFamily: font.body,
                textAlign: "left",
                cursor: canSwitch ? "pointer" : "not-allowed",
                opacity: canSwitch ? 1 : 0.72,
              }}
            >
              <span
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                }}
              >
                <span style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                  <Icon name={active ? "check" : "building"} size={16} />
                  <span
                    style={{
                      fontSize: 14.5,
                      fontWeight: active ? 700 : 600,
                      color: active ? "var(--hd-accent)" : color.ink900,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {property.name}
                  </span>
                </span>
                <span
                  className="hd-tabular"
                  style={{ fontSize: 12.5, fontWeight: 700, color: color.goldBright, flexShrink: 0 }}
                >
                  {coinsPerDollarLabel(property.effectiveCoinsPerDollar)}
                </span>
              </span>

              <span
                style={{
                  display: "flex",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 6,
                  fontSize: 11.5,
                  color: color.ink400,
                }}
              >
                <span>{occupancyLabel(property.occupancyPct)} occupancy</span>
                <span aria-hidden="true">·</span>
                <span>{STATUS_LABEL[property.status]}</span>
                {offer ? <Badge variant="orange">{offer}</Badge> : null}
              </span>
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}
