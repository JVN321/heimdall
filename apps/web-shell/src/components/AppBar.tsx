import { BrandMark, Icon, ThemeToggle, Wordmark, font } from "@resort/ui";

import type { Account, Property } from "../lib/auth.js";
import type { LiveConnection } from "../lib/events.js";
import { LiveConnectionDot } from "./LiveActivity.js";

/**
 * Compact property control: the name only. Earn rate, occupancy and any live
 * offer belong to the picker (`PropertyPicker`), so the bar never has to fight
 * for width on a 360 px phone.
 */
function PropertyTrigger({
  property,
  canSwitch,
  onOpen,
}: {
  property: Property | null;
  canSwitch: boolean;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      className="hd-property-trigger"
      onClick={onOpen}
      disabled={!canSwitch || property === null}
      aria-label={
        property
          ? `Property: ${property.name}. ${canSwitch ? "Change property" : "Scoped to your role"}`
          : "No property selected"
      }
    >
      <Icon name="building" size={14} />
      <span className="hd-property-name">{property?.name ?? "Property"}</span>
      <span className="hd-property-chevron">
        <Icon name="chevron" size={13} />
      </span>
    </button>
  );
}

export function AppBar({
  account,
  property,
  connection,
  canSwitchProperties,
  onOpenAccount,
  onOpenProperty,
}: {
  account: Account;
  property: Property | null;
  connection: LiveConnection;
  canSwitchProperties: boolean;
  onOpenAccount: () => void;
  onOpenProperty: () => void;
}) {
  return (
    <header className="hd-appbar">
      <div className="hd-appbar-inner">
        <div className="hd-appbar-left">
          <span className="hd-appbar-brand">
            <BrandMark size={28} />
            <span className="hd-wordmark">
              <Wordmark size={15} />
            </span>
          </span>
          <LiveConnectionDot connection={connection} />
        </div>

        <div className="hd-appbar-right">
          <PropertyTrigger
            property={property}
            canSwitch={canSwitchProperties}
            onOpen={onOpenProperty}
          />

          <div className="hd-hide-mobile">
            <ThemeToggle compact />
          </div>

          <button
            type="button"
            className="hd-avatar"
            onClick={onOpenAccount}
            aria-label={`Account: ${account.displayName}, ${account.role}`}
            style={{ fontFamily: font.display }}
          >
            {account.displayName.slice(0, 1).toUpperCase()}
          </button>
        </div>
      </div>
    </header>
  );
}
