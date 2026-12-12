import { useState } from "react";

import {
  Badge,
  ShadcnButton,
  ShadcnCard,
  color,
  font,
  radius,
} from "@resort/ui";
import type { BadgeProps } from "@resort/ui";

import type { OfflinePass } from "../lib/passes.js";
import { formatDateTime, shortId } from "../lib/format.js";
import { glassSurface, eyebrowStyle, sectionHeadingStyle, mutedTextStyle } from "../lib/theme.js";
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
  tone: BadgeProps["variant"];
};

function passState(pass: OfflinePass): PassState {
  if (pass.passExpiresAt) {
    const expires = new Date(pass.passExpiresAt);
    if (Number.isNaN(expires.getTime())) {
      return { expired: false, label: "Valid once", tone: "success" };
    }
    if (expires.getTime() < Date.now()) {
      return { expired: true, label: "Expired · refresh", tone: "destructive" };
    }
    return { expired: false, label: `Valid · ${formatDateTime(pass.passExpiresAt)}`, tone: "success" };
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

  return (
    <section
      aria-labelledby="offline-passes"
      style={{
        ...glassSurface,
        border: `1px solid ${color.lineSoft}`,
        borderRadius: radius.card,
        padding: 18,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "start" }}>
        <div>
          <p style={eyebrowStyle}>On this device</p>
          <h2 id="offline-passes" style={sectionHeadingStyle}>
            Offline passes
          </h2>
        </div>
        <div style={{ display: "flex", gap: 4, flexWrap: "wrap", justifyContent: "end" }}>
          <Badge variant="secondary">{passes.length} saved</Badge>
          <Badge variant={online ? "success" : "yellow"}>{online ? "Synced" : "Offline"}</Badge>
        </div>
      </div>

      <p style={{ ...mutedTextStyle, marginTop: 4 }}>
        Passes stay on this device and validate at the door without a connection.
      </p>

      {passes.length === 0 ? (
        <p style={{ ...mutedTextStyle, marginTop: 12, color: color.ink400 }}>
          No saved passes yet. Book a venue to issue one.
        </p>
      ) : compact ? (
        <div style={{ marginTop: 12, display: "grid", gap: 8 }}>
          {passes.map((pass) => {
            const state = passState(pass);
            return (
              <ShadcnCard
                key={pass.reservationId}
                style={{
                  display: "flex",
                  gap: 12,
                  alignItems: "center",
                  padding: 8,
                  boxShadow: "none",
                }}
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
                    <Badge variant={state.tone}>{state.label}</Badge>
                    <span style={{ fontSize: 10, color: color.ink400 }}>
                      Saved {formatDateTime(pass.createdAt)}
                    </span>
                  </div>
                </div>
                <ShadcnButton
                  type="button"
                  variant="quiet"
                  size="sm"
                  onClick={() => onRemove(pass.reservationId)}
                  aria-label={`Remove pass for ${pass.title}`}
                >
                  Remove
                </ShadcnButton>
              </ShadcnCard>
            );
          })}
        </div>
      ) : (
        <div
          style={{
            marginTop: 12,
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 210px), 1fr))",
            gap: 12,
          }}
        >
          {passes.map((pass) => {
            const preview = Boolean(previewing.has(pass.reservationId) && pass.expiredPassToken);
            const displayPass = preview ? expiredPreview(pass) : pass;
            const state = passState(displayPass);
            return (
              <ShadcnCard
                key={pass.reservationId}
                style={{
                  display: "grid",
                  gap: 8,
                  justifyItems: "center",
                  alignContent: "start",
                  padding: 12,
                  boxShadow: "none",
                }}
              >
                <PassMatrix pass={displayPass} size={132} />
                <Badge variant={state.tone}>{state.label}</Badge>
                <span style={{ fontSize: 10, color: color.ink400 }}>
                  {pass.propertyName} · saved {formatDateTime(pass.createdAt)}
                </span>
                {state.expired ? (
                  <span style={{ fontSize: 10, color: color.red }}>
                    The door will reject this pass. Refresh it in Bookings.
                  </span>
                ) : null}
                {pass.expiredPassToken ? (
                  <ShadcnButton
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
                  </ShadcnButton>
                ) : null}
                <ShadcnButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onRemove(pass.reservationId)}
                  aria-label={`Remove pass for ${pass.title}`}
                >
                  Remove
                </ShadcnButton>
              </ShadcnCard>
            );
          })}
        </div>
      )}
    </section>
  );
}
