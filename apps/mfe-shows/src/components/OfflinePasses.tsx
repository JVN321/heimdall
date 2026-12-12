import { useState } from "react";

import { Button, Card, Pill, border, color, font, radius, shadow, space } from "@resort/ui";
import type { PillTone } from "@resort/ui";

import type { OfflinePass } from "../lib/passes.js";
import { formatDateTime, shortId } from "../lib/format.js";
import { glassSurface } from "../lib/theme.js";
import { PassMatrix } from "./PassMatrix.js";

type OfflinePassesProps = {
  passes: readonly OfflinePass[];
  online: boolean;
  onRemove: (reservationId: string) => void;
  /** Dense rows for the Desk/Book sidebars instead of the full QR grid. */
  compact?: boolean;
};

type PassState = {
  expired: boolean;
  label: string;
  tone: PillTone;
};

function passState(pass: OfflinePass): PassState {
  if (pass.passExpiresAt) {
    const expires = new Date(pass.passExpiresAt);
    if (Number.isNaN(expires.getTime())) {
      return { expired: false, label: "Valid once", tone: "green" };
    }
    if (expires.getTime() < Date.now()) {
      return { expired: true, label: "Expired · refresh", tone: "red" };
    }
    return { expired: false, label: `Valid · ${formatDateTime(pass.passExpiresAt)}`, tone: "green" };
  }
  // Legacy cached passes predate signed tokens; staff can still type the id.
  return { expired: false, label: "Unsigned · type the id", tone: "yellow" };
}

function expiredPreview(pass: OfflinePass): OfflinePass {
  return {
    ...pass,
    passToken: pass.expiredPassToken ?? pass.passToken,
    passExpiresAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
  };
}

export function OfflinePasses({ passes, online, onRemove, compact = false }: OfflinePassesProps) {
  const [previewing, setPreviewing] = useState<ReadonlySet<string>>(new Set());

  const header = (
    <div style={{ display: "flex", justifyContent: "space-between", gap: space.md, alignItems: "start" }}>
      <div>
        <p
          style={{
            margin: 0,
            fontSize: 10,
            fontWeight: 700,
            letterSpacing: "0.14em",
            textTransform: "uppercase",
            color: color.ink400,
          }}
        >
          On this device
        </p>
        <h2
          id="offline-passes"
          style={{
            margin: `${space.xs}px 0 0`,
            fontFamily: font.display,
            fontSize: 20,
            letterSpacing: "-0.01em",
            color: color.ink900,
          }}
        >
          Offline passes
        </h2>
      </div>
      <div style={{ display: "flex", gap: space.xs, flexWrap: "wrap", justifyContent: "end" }}>
        <Pill>{passes.length} saved</Pill>
        <Pill tone={online ? "green" : "yellow"}>{online ? "Synced" : "Offline"}</Pill>
      </div>
    </div>
  );

  return (
    <section
      aria-labelledby="offline-passes"
      style={{
        ...glassSurface,
        border: border.glass,
        borderRadius: radius.card,
        boxShadow: shadow.raised,
        padding: space.xl,
      }}
    >
      {header}

      <p style={{ margin: `${space.xs}px 0 0`, fontSize: 12, color: color.ink600 }}>
        Passes are signed and written to local storage when a booking is confirmed, so the door can
        still validate you in a dead zone.
      </p>

      {passes.length === 0 ? (
        <p style={{ margin: `${space.md}px 0 0`, fontSize: 13, color: color.ink400 }}>
          No saved passes yet. Book a venue to issue one.
        </p>
      ) : compact ? (
        <div style={{ marginTop: space.md, display: "grid", gap: space.sm }}>
          {passes.map((pass) => {
            const state = passState(pass);
            return (
              <Card
                key={pass.reservationId}
                raised={false}
                padding={space.sm}
                style={{ display: "flex", gap: space.md, alignItems: "center" }}
              >
                <PassMatrix pass={pass} size={76} caption={false} />
                <div style={{ display: "grid", gap: 4, flex: 1, minWidth: 0 }}>
                  <span
                    style={{
                      fontFamily: font.display,
                      fontSize: 15,
                      fontWeight: 600,
                      color: color.ink900,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {pass.title}
                  </span>
                  <span style={{ fontSize: 11, color: color.ink600 }}>
                    {pass.propertyName} · {shortId(pass.reservationId)}
                  </span>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                    <Pill tone={state.tone}>{state.label}</Pill>
                    <span style={{ fontSize: 10, color: color.ink400 }}>
                      Saved {formatDateTime(pass.createdAt)}
                    </span>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="quiet"
                  size="sm"
                  onClick={() => onRemove(pass.reservationId)}
                  aria-label={`Remove pass for ${pass.title}`}
                >
                  Remove
                </Button>
              </Card>
            );
          })}
        </div>
      ) : (
        <div
          style={{
            marginTop: space.md,
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 210px), 1fr))",
            gap: space.md,
          }}
        >
          {passes.map((pass) => {
            const preview = Boolean(previewing.has(pass.reservationId) && pass.expiredPassToken);
            const displayPass = preview ? expiredPreview(pass) : pass;
            const state = passState(displayPass);
            return (
              <Card
                key={pass.reservationId}
                raised={false}
                padding={space.md}
                style={{ display: "grid", gap: space.sm, justifyItems: "center", alignContent: "start" }}
              >
                <PassMatrix pass={displayPass} size={132} />
                <Pill tone={state.tone}>{state.label}</Pill>
                <span style={{ fontSize: 10, color: color.ink400 }}>
                  {pass.propertyName} · saved {formatDateTime(pass.createdAt)}
                </span>
                {state.expired ? (
                  <span style={{ fontSize: 10, color: color.red }}>
                    The door will reject this pass. Refresh it in Bookings.
                  </span>
                ) : null}
                {pass.expiredPassToken ? (
                  <Button
                    type="button"
                    variant="quiet"
                    size="sm"
                    onClick={() =>
                      setPreviewing((current) => {
                        const next = new Set(current);
                        if (next.has(pass.reservationId)) next.delete(pass.reservationId);
                        else next.add(pass.reservationId);
                        return next;
                      })
                    }
                    aria-pressed={preview}
                  >
                    {preview ? "Hide expired" : "Preview expired"}
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onRemove(pass.reservationId)}
                  aria-label={`Remove pass for ${pass.title}`}
                >
                  Remove
                </Button>
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
}
