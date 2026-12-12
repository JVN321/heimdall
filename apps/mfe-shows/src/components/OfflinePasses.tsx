import { Button } from "@resort/ui";

import type { OfflinePass } from "../lib/passes.js";
import { formatDateTime } from "../lib/format.js";
import { PassMatrix } from "./PassMatrix.js";
import {
  cardStyle,
  eyebrowStyle,
  mutedTextStyle,
  sectionHeadingStyle,
  theme,
} from "../lib/theme.js";

type OfflinePassesProps = {
  passes: readonly OfflinePass[];
  online: boolean;
  onRemove: (reservationId: string) => void;
};

export function OfflinePasses({ passes, online, onRemove }: OfflinePassesProps) {
  return (
    <section aria-labelledby="offline-passes" style={cardStyle}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
        <div>
          <p style={eyebrowStyle}>On this device</p>
          <h2 id="offline-passes" style={sectionHeadingStyle}>
            Offline passes
          </h2>
        </div>
        <span style={{ fontSize: 12, color: online ? theme.faint : theme.goldBright }}>
          {passes.length} saved · {online ? "synced" : "offline"}
        </span>
      </div>

      <p style={{ ...mutedTextStyle, marginTop: 6 }}>
        Passes are written to local storage when a booking is confirmed, so the door can still
        validate you in a dead zone.
      </p>

      {passes.length === 0 ? (
        <p style={{ ...mutedTextStyle, marginTop: 12 }}>
          No saved passes yet. Book a venue to issue one.
        </p>
      ) : (
        <div
          style={{
            marginTop: 12,
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 210px), 1fr))",
            gap: 12,
          }}
        >
          {passes.map((pass) => (
            <article
              key={pass.reservationId}
              style={{
                border: `1px solid ${theme.border}`,
                borderRadius: 12,
                background: theme.bg,
                padding: 12,
                display: "grid",
                gap: 8,
                justifyItems: "center",
              }}
            >
              <PassMatrix pass={pass} size={132} />
              <p style={{ margin: 0, fontSize: 12, color: theme.muted, textAlign: "center" }}>
                {pass.propertyName}
                <br />
                <span style={{ color: theme.faint }}>
                  Saved {formatDateTime(pass.createdAt)}
                </span>
              </p>
              <Button
                type="button"
                variant="ghost"
                onClick={() => onRemove(pass.reservationId)}
                style={{ padding: "4px 10px", fontSize: 11, borderColor: theme.borderStrong }}
              >
                Remove
              </Button>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
