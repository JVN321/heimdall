import { useEffect, useState } from "react";

import { Badge, Icon, ShadcnButton, color, font, radius } from "@resort/ui";
import type { BadgeProps } from "@resort/ui";

import { formatDateTime } from "../lib/format.js";
import type { OfflinePass } from "../lib/passes.js";
import {
  copyPassToken,
  passTokenLabel,
  passViewStatus,
  type PassViewData,
  type PassViewStatus,
} from "../lib/passView.js";
import { eyebrowStyle, mutedTextStyle } from "../lib/theme.js";
import { PassMatrix } from "./PassMatrix.js";

/** `perk` is a points-bought voucher; `pass` is a booked venue reservation. */
export type PassDetailsKind = "pass" | "perk";

type PassDetailsProps = {
  view: PassViewData;
  /** Swaps the door copy for perk-voucher copy; the QR and token handling is shared. */
  kind?: PassDetailsKind;
};

const STATUS_META: Record<PassViewStatus, { label: string; tone: BadgeProps["variant"] }> = {
  valid: { label: "Valid", tone: "success" },
  expired: { label: "Expired", tone: "destructive" },
  unsigned: { label: "Unsigned", tone: "yellow" },
  used: { label: "Used", tone: "quiet" },
};

const PASS_IDLE_HINT = "Staff scan the QR or type this value at the door.";
const PERK_IDLE_HINT = "Staff scan the QR or type this token at the venue.";

function statusDetail(view: PassViewData, status: PassViewStatus, kind: PassDetailsKind): string {
  const perk = kind === "perk";

  switch (status) {
    case "used":
      if (perk) {
        return view.usedAt
          ? `Used ${formatDateTime(view.usedAt)} · this one-time voucher is used.`
          : "This one-time voucher has already been used.";
      }
      return view.usedAt
        ? `Checked in ${formatDateTime(view.usedAt)} · this one-time pass is used.`
        : "This one-time pass has already been used.";
    case "expired":
      if (perk) {
        return view.expiresAt
          ? `Expired ${formatDateTime(view.expiresAt)} · the venue will reject it.`
          : "This voucher has expired.";
      }
      return view.expiresAt
        ? `Expired ${formatDateTime(view.expiresAt)} · the door will reject it. Refresh it in Bookings.`
        : "This pass has expired. Refresh it in Bookings.";
    case "unsigned":
      return perk
        ? "This voucher has no token. Reopen Passes to load it again."
        : "Unsigned pass · refresh it in Bookings so the door can scan a signed token.";
    case "valid":
      if (view.expiresAt) return `Valid once · until ${formatDateTime(view.expiresAt)}`;
      return perk ? "Valid once · show at the venue" : "Valid once · show at the door";
  }
}

export type PassDetailsCopy = {
  /** Label above the token value. */
  eyebrow: string;
  /** One line describing the current state and its next step. */
  status: string;
  /** Clipboard hint, empty once the pass can no longer be used. */
  hint: string;
};

/** Pure copy model, so the perk/pass wording is testable without a DOM. */
export function passDetailsCopy(
  view: PassViewData,
  status: PassViewStatus,
  kind: PassDetailsKind = "pass",
): PassDetailsCopy {
  const signed = view.token != null && view.token.trim().length > 0;
  const usable = status === "valid" || status === "unsigned";

  return {
    eyebrow: kind === "perk" ? "Perk token" : signed ? "Pass token" : "Reservation id",
    status: statusDetail(view, status, kind),
    hint: usable ? (kind === "perk" ? PERK_IDLE_HINT : PASS_IDLE_HINT) : "",
  };
}

/**
 * The single pass behind every "View pass" action: QR, signed token and copy
 * action. Mounted only inside a `Dialog` so no QR is ever always-visible.
 *
 * The QR keeps the token or, for legacy passes, the reservation id — the same
 * value the copy button writes. Both wrap anywhere so a long `hd1:` or `hp1:`
 * payload cannot widen the dialog on a 390px phone.
 */
export function PassDetails({ view, kind = "pass" }: PassDetailsProps) {
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const status = passViewStatus(view);
  const meta = STATUS_META[status];
  const token = passTokenLabel(view);
  const copyModel = passDetailsCopy(view, status, kind);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copy = (): void => {
    void copyPassToken(token)
      .then((ok) => {
        setCopied(ok);
        setCopyFailed(!ok);
      })
      .catch(() => {
        // The clipboard helper reports, it never rejects; this is belt and braces.
        setCopied(false);
        setCopyFailed(true);
      });
  };

  const matrixPass: OfflinePass = {
    reservationId: view.reservationId,
    title: view.title,
    propertyName: "Resort property",
    createdAt: view.createdAt,
    // The matrix payload is the token (or the id when unsigned); the seed is
    // kept because older cached passes still render through the same component.
    seed: view.reservationId,
    passToken: view.token,
    passExpiresAt: view.expiresAt,
  };

  return (
    <div style={{ display: "grid", gap: 14, minWidth: 0, width: "100%" }}>
      <div style={{ display: "grid", justifyItems: "center", gap: 10, minWidth: 0 }}>
        <PassMatrix pass={matrixPass} size={200} caption={false} />
        <Badge variant={meta.tone}>{meta.label}</Badge>
      </div>

      <p
        style={{
          ...mutedTextStyle,
          margin: 0,
          textAlign: "center",
          ...(status === "expired" ? { color: color.red } : {}),
        }}
      >
        {copyModel.status}
      </p>

      <div style={{ display: "grid", gap: 6, minWidth: 0 }}>
        <p style={eyebrowStyle}>{copyModel.eyebrow}</p>
        <code
          style={{
            display: "block",
            width: "100%",
            minWidth: 0,
            boxSizing: "border-box",
            padding: "10px 12px",
            border: `1px solid ${color.lineSoft}`,
            borderRadius: radius.soft,
            background: color.surface2,
            fontFamily: font.mono,
            fontSize: 11.5,
            lineHeight: 1.5,
            color: color.ink600,
            overflowWrap: "anywhere",
            wordBreak: "break-word",
            userSelect: "all",
          }}
        >
          {token}
        </code>
      </div>

      <ShadcnButton
        type="button"
        variant={copied ? "secondary" : "primary"}
        onClick={copy}
        style={{ width: "100%", minHeight: 46 }}
      >
        {copied ? <Icon name="check" size={16} /> : null}
        {copied ? "Copied" : "Copy token"}
      </ShadcnButton>

      <p
        role="status"
        aria-live="polite"
        style={{
          margin: 0,
          fontSize: 11.5,
          lineHeight: 1.45,
          color: copied ? color.green : copyFailed ? color.red : color.ink400,
        }}
      >
        {copied
          ? "Copied to clipboard."
          : copyFailed
            ? "Could not copy automatically. Press and hold the token to select it."
            : copyModel.hint}
      </p>
    </div>
  );
}
