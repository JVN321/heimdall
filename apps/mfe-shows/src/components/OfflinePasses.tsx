import { useId, useState } from "react";

import {
  Badge,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  ShadcnButton,
  color,
  font,
} from "@resort/ui";
import type { BadgeProps } from "@resort/ui";

import type { OfflinePass } from "../lib/passes.js";
import { passViewFromOfflinePass, passViewStatus, type PassViewStatus } from "../lib/passView.js";
import { formatDateTime, shortId } from "../lib/format.js";
import { panelSurface, eyebrowStyle, sectionHeadingStyle, mutedTextStyle } from "../lib/theme.js";
import { PassDetails } from "./PassDetails.js";

type OfflinePassesProps = {
  passes: readonly OfflinePass[];
  online: boolean;
  onRemove: (reservationId: string) => void;
  /** Tighter row padding for the Desk/Book sidebars. */
  compact?: boolean;
};

const STATUS_META: Record<PassViewStatus, { label: string; tone: BadgeProps["variant"] }> = {
  valid: { label: "Valid", tone: "success" },
  expired: { label: "Expired · refresh", tone: "destructive" },
  unsigned: { label: "Unsigned", tone: "yellow" },
  used: { label: "Used", tone: "quiet" },
};

/** The selected pass plus which token snapshot the dialog is showing. */
type PassViewer = {
  reservationId: string;
  previewExpired: boolean;
};

function expiredPreview(pass: OfflinePass): OfflinePass {
  return {
    ...pass,
    passToken: pass.expiredPassToken ?? pass.passToken ?? null,
    passExpiresAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
  };
}

export function OfflinePasses({ passes, online, onRemove, compact = false }: OfflinePassesProps) {
  const [viewer, setViewer] = useState<PassViewer | null>(null);
  const dialogTitleId = useId();
  const dialogDescriptionId = useId();

  const selected = viewer
    ? (passes.find((pass) => pass.reservationId === viewer.reservationId) ?? null)
    : null;
  const previewExpired = viewer?.previewExpired === true && selected?.expiredPassToken != null;
  const displayPass = selected && previewExpired ? expiredPreview(selected) : selected;
  const displayView = displayPass ? passViewFromOfflinePass(displayPass) : null;

  return (
    <section aria-labelledby="offline-passes" style={{ ...panelSurface, minWidth: 0 }}>
      <div
        style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "start" }}
      >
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
      ) : (
        <ul style={{ listStyle: "none", margin: "8px 0 0", padding: 0, minWidth: 0 }}>
          {passes.map((pass) => {
            const state = STATUS_META[passViewStatus(passViewFromOfflinePass(pass))];
            return (
              <li
                key={pass.reservationId}
                style={{
                  listStyle: "none",
                  display: "grid",
                  gap: 6,
                  alignContent: "start",
                  padding: compact ? "10px 0" : "12px 0",
                  borderBottom: `1px solid ${color.lineSoft}`,
                  minWidth: 0,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "start",
                    justifyContent: "space-between",
                    gap: 8,
                    minWidth: 0,
                  }}
                >
                  <span
                    style={{
                      minWidth: 0,
                      fontFamily: font.display,
                      fontSize: 15.5,
                      fontWeight: 600,
                      lineHeight: 1.25,
                      color: color.ink900,
                      overflowWrap: "anywhere",
                    }}
                  >
                    {pass.title}
                  </span>
                  <Badge variant={state.tone} style={{ flexShrink: 0 }}>
                    {state.label}
                  </Badge>
                </div>

                <span
                  style={{
                    fontSize: 11.5,
                    lineHeight: 1.4,
                    color: color.ink600,
                    overflowWrap: "anywhere",
                  }}
                >
                  {pass.propertyName} · {shortId(pass.reservationId)}
                </span>

                <span style={{ fontSize: 11, color: color.ink400 }}>
                  Saved {formatDateTime(pass.createdAt)}
                </span>

                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "flex-end",
                    gap: 8,
                    paddingTop: 2,
                  }}
                >
                  <ShadcnButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      setViewer({ reservationId: pass.reservationId, previewExpired: false })
                    }
                    style={{ minHeight: 44 }}
                  >
                    View pass
                  </ShadcnButton>
                  <ShadcnButton
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => onRemove(pass.reservationId)}
                    aria-label={`Remove pass for ${pass.title}`}
                    style={{ minHeight: 44 }}
                  >
                    Remove
                  </ShadcnButton>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Dialog
        open={selected != null}
        onOpenChange={(next) => {
          if (!next) setViewer(null);
        }}
      >
        {selected ? (
          <DialogContent
            aria-labelledby={dialogTitleId}
            aria-describedby={dialogDescriptionId}
            style={{ maxWidth: 420 }}
          >
            <DialogHeader>
              <DialogTitle id={dialogTitleId}>{selected.title}</DialogTitle>
              <DialogDescription id={dialogDescriptionId}>
                {selected.propertyName} · saved {formatDateTime(selected.createdAt)}
              </DialogDescription>
            </DialogHeader>

            {selected.expiredPassToken ? (
              <div
                role="group"
                aria-label="Pass preview"
                style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}
              >
                <ShadcnButton
                  type="button"
                  size="sm"
                  variant={previewExpired ? "outline" : "primary"}
                  aria-pressed={!previewExpired}
                  onClick={() =>
                    setViewer((current) =>
                      current ? { ...current, previewExpired: false } : current,
                    )
                  }
                  style={{ flex: "1 1 120px", minHeight: 44 }}
                >
                  Live pass
                </ShadcnButton>
                <ShadcnButton
                  type="button"
                  size="sm"
                  variant={previewExpired ? "primary" : "outline"}
                  aria-pressed={previewExpired}
                  onClick={() =>
                    setViewer((current) =>
                      current ? { ...current, previewExpired: true } : current,
                    )
                  }
                  style={{ flex: "1 1 120px", minHeight: 44 }}
                >
                  Expired pass
                </ShadcnButton>
              </div>
            ) : null}

            {displayView ? (
              <PassDetails
                key={`${displayView.reservationId}:${displayView.token ?? "unsigned"}`}
                view={displayView}
              />
            ) : null}

            <DialogFooter>
              <ShadcnButton
                type="button"
                variant="ghost"
                onClick={() => setViewer(null)}
                style={{ width: "100%", minHeight: 44 }}
              >
                Close
              </ShadcnButton>
            </DialogFooter>
          </DialogContent>
        ) : null}
      </Dialog>
    </section>
  );
}
