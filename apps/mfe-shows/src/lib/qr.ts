import jsQR from "jsqr";
import qrcode from "qrcode-generator";

/**
 * Real QR encode/decode for reservation passes.
 *
 * `qrcode-generator` produces a standards-compliant model-2 symbol (byte mode,
 * EC level M) and `jsqr` decodes a captured frame. Both are tiny, MIT and run
 * in a browser, a Capacitor WebView and Node, so the same pass path is used
 * everywhere. See docs/13-REDESIGN-PLAN.md §6.
 */

export const PASS_PREFIX = "hd1";

/**
 * Perk vouchers reuse the signed-token shape but never the pass prefix: a desk
 * must not send a voucher to reservation check-in, and a pass must never be
 * burned as a voucher.
 */
export const PERK_PREFIX = "hp1";

export type QrMatrix = {
  size: number;
  /** Row-major, `size * size` cells. */
  cells: boolean[];
  version: number;
  errorCorrection: "L" | "M" | "Q" | "H";
};

const ERROR_CORRECTION = "M" as const;

export function encodeQr(text: string): QrMatrix {
  // Type 0 selects the smallest version that fits; EC M survives a phone
  // camera at arm's length without inflating the module count.
  const code = qrcode(0, ERROR_CORRECTION);
  code.addData(text, "Byte");
  code.make();
  const size = code.getModuleCount();
  const cells = Array.from({ length: size * size }, (_, index) => {
    const row = Math.floor(index / size);
    const col = index % size;
    return code.isDark(row, col);
  });
  return {
    size,
    cells,
    version: Math.max(1, Math.floor((size - 17) / 4)),
    errorCorrection: ERROR_CORRECTION,
  };
}

export type ParsedPass = {
  reservationId: string;
  /** Full `hd1:` payload when the scan carried a signed token. */
  passToken: string | null;
};

type SignedPayload = {
  id: string;
  /** The payload exactly as scanned, whitespace trimmed. */
  token: string;
};

/**
 * `<prefix>:<id>:<expEpoch>:<mac>` in full. The MAC is opaque here — only the
 * server can verify it — so this guard rejects a scan that could never redeem
 * instead of letting a malformed token reach the API.
 */
function parseSignedPayload(raw: string, prefix: string): SignedPayload | null {
  const parts = raw.split(":");
  if (parts.length !== 4) return null;
  const [lead, id, expEpoch, mac] = parts;
  if (lead !== prefix) return null;
  if (!id || !expEpoch || !mac) return null;
  if (!/^\d+$/.test(expEpoch)) return null;
  if (!/^[0-9a-f]{16,128}$/i.test(mac)) return null;
  return { id, token: raw };
}

/**
 * Accepts a signed pass, a `?pass=` URL or a bare reservation id (manual
 * entry and legacy passes). Returns null for anything that cannot be a pass.
 */
export function parsePassPayload(raw: string): ParsedPass | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) return null;

  if (trimmed.startsWith(`${PASS_PREFIX}:`)) {
    const signed = parseSignedPayload(trimmed, PASS_PREFIX);
    return signed ? { reservationId: signed.id, passToken: signed.token } : null;
  }

  try {
    const url = new URL(trimmed);
    const pass = url.searchParams.get("pass") ?? url.searchParams.get("passToken");
    const id = url.searchParams.get("r") ?? url.searchParams.get("reservation");
    if (pass && pass.startsWith(`${PASS_PREFIX}:`)) return parsePassPayload(pass);
    if (id) return { reservationId: id, passToken: null };
  } catch {
    // Not a URL: fall through to the bare-id branch.
  }

  if (/^[A-Za-z0-9_-]{6,64}$/.test(trimmed)) {
    return { reservationId: trimmed, passToken: null };
  }
  return null;
}

export type ParsedPerk = {
  /** The perk redemption the token was issued for. */
  voucherId: string;
  /** Full `hp1:` payload, sent verbatim to `redeemPerkVoucher`. */
  token: string;
};

/**
 * Accepts only a complete `hp1:` voucher token. Passes and bare ids return
 * null so the desk can route them to check-in instead.
 */
export function parsePerkPayload(raw: string): ParsedPerk | null {
  const trimmed = raw.trim();
  if (!trimmed.startsWith(`${PERK_PREFIX}:`)) return null;
  const signed = parseSignedPayload(trimmed, PERK_PREFIX);
  if (!signed) return null;
  return { voucherId: signed.id, token: signed.token };
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not read the captured frame"));
    image.src = dataUrl;
  });
}

/** Decode a JPEG/PNG data URL captured by the camera. */
export async function decodeQrFromDataUrl(dataUrl: string): Promise<string | null> {
  const image = await loadImage(dataUrl);
  const canvas = document.createElement("canvas");
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  if (width === 0 || height === 0) return null;
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(image, 0, 0, width, height);
  const pixels = context.getImageData(0, 0, width, height);
  const result = jsQR(pixels.data, pixels.width, pixels.height, {
    inversionAttempts: "attemptBoth",
  });
  return result?.data ?? null;
}

/** True when the browser can decode from a single captured still. */
export function canDecodeStillFrame(): boolean {
  return typeof document !== "undefined" && typeof Image !== "undefined";
}
