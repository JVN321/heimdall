/**
 * Pass-viewer model shared by Bookings and the offline pass list.
 *
 * A pass is the signed `hd1:` payload rendered as the QR, plus its expiry. A
 * cached pass issued before tokens existed carries no payload, so the
 * reservation id stays the value staff type at the door. Everything here is
 * safe to import in Node (tests) and never throws into the render tree.
 */

import type { OfflinePass } from "./passes.js";

export type PassViewData = {
  reservationId: string;
  title: string;
  /** When the pass was issued: the booking time for a live reservation. */
  createdAt: string;
  /** Signed `hd1:` payload; null for legacy cached passes and used passes. */
  token: string | null;
  /** ISO expiry of the signed token, or null when there is no signed token. */
  expiresAt: string | null;
  /** Check-in time when the reservation consumed its one-time pass. */
  usedAt?: string | null;
};

export type PassViewStatus = "valid" | "expired" | "unsigned" | "used";

/** The value the door scans or types: the signed token, else the reservation id. */
export function passTokenLabel(view: PassViewData): string {
  const token = view.token?.trim() ?? "";
  return token.length > 0 ? token : view.reservationId;
}

/**
 * Status precedence matters: a consumed pass never becomes valid again, and a
 * legacy pass without a token is unsigned even though it has no expiry.
 */
export function passViewStatus(view: PassViewData, now: number = Date.now()): PassViewStatus {
  if (view.usedAt != null && view.usedAt.length > 0) return "used";
  const token = view.token?.trim() ?? "";
  if (token.length === 0) return "unsigned";
  if (view.expiresAt == null) return "valid";
  const expires = new Date(view.expiresAt).getTime();
  if (Number.isNaN(expires)) return "valid";
  return expires <= now ? "expired" : "valid";
}

/** One cached pass as the dialog model; legacy passes surface their id. */
export function passViewFromOfflinePass(pass: OfflinePass): PassViewData {
  return {
    reservationId: pass.reservationId,
    title: pass.title,
    createdAt: pass.createdAt,
    token: pass.passToken ?? null,
    expiresAt: pass.passExpiresAt ?? null,
  };
}

function clipboardApi(): Clipboard | null {
  if (typeof navigator === "undefined") return null;
  const clipboard = navigator.clipboard;
  return clipboard && typeof clipboard.writeText === "function" ? clipboard : null;
}

/** Hidden textarea + `execCommand`, for insecure origins and older WebViews. */
function copyWithTextarea(value: string): boolean {
  if (typeof document === "undefined" || document.body == null) return false;

  const area = document.createElement("textarea");
  area.value = value;
  area.readOnly = true;
  area.setAttribute("aria-hidden", "true");
  area.tabIndex = -1;
  area.style.position = "fixed";
  area.style.top = "0";
  area.style.left = "0";
  area.style.width = "1px";
  area.style.height = "1px";
  area.style.opacity = "0";
  area.style.pointerEvents = "none";
  document.body.appendChild(area);

  // Snapshot the guest's selection so copying does not move their caret; a
  // browser without a usable selection still copies, it just skips the restore.
  let previous: Range | null = null;
  try {
    const selection = document.getSelection();
    previous = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
  } catch {
    // No usable selection; copy without restoring.
  }

  try {
    area.select();
    area.setSelectionRange(0, value.length);
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    area.remove();
    if (previous) {
      try {
        const selection = document.getSelection();
        if (selection) {
          selection.removeAllRanges();
          selection.addRange(previous);
        }
      } catch {
        // Restoring selection is cosmetic; the copy already happened.
      }
    }
  }
}

/**
 * Copies the pass value and reports success instead of rejecting. Clipboard
 * permission is denied on insecure origins and in some in-app WebViews, so the
 * textarea path is a first-class fallback rather than an error state.
 */
export async function copyPassToken(value: string): Promise<boolean> {
  if (value.length === 0) return false;

  try {
    const clipboard = clipboardApi();
    if (clipboard) {
      try {
        await clipboard.writeText(value);
        return true;
      } catch {
        // Fall through to the legacy path.
      }
    }
    return copyWithTextarea(value);
  } catch {
    return false;
  }
}
