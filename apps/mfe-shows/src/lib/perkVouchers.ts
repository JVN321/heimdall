/**
 * Perk vouchers: the one-time `hp1:` credit a member buys with points.
 *
 * The BFF owns the document; this module owns the boundary. The token is the
 * value staff scan at the venue, so it is parsed here but only ever rendered
 * inside the pass dialog — list rows never see it.
 */

import type { EarnCategory } from "@resort/contracts";

import { GraphQLRequestError, graphqlRequest } from "./graphql.js";
import type { PassViewData } from "./passView.js";

/** Mirrors the `PerkVoucherStatus` enum in the BFF schema. */
export type PerkVoucherStatus = "ISSUED" | "REDEEMED";

/** What the guest sees: live, already taken at the venue, or past its TTL. */
export type PerkVoucherState = "valid" | "used" | "expired";

export type PerkVoucher = {
  id: string;
  perkId: string;
  perkName: string;
  description: string;
  category: EarnCategory;
  pointCost: number;
  propertyId: string | null;
  propertyName: string | null;
  memberName: string;
  token: string;
  expiresAt: string;
  status: PerkVoucherStatus;
  redeemedAt: string | null;
};

/**
 * Root key the loyalty remote invalidates right after `redeemPerk`, so the new
 * voucher is already loaded when the guest opens Passes.
 */
export const perkVoucherQueryKey = ["perkvouchers"] as const;

const PERK_VOUCHERS_QUERY = `query PerkVouchers {
  perkVouchers {
    id
    perkId
    perkName
    description
    category
    pointCost
    propertyId
    propertyName
    memberName
    token
    expiresAt
    status
    redeemedAt
  }
}`;

const EARN_CATEGORIES: readonly EarnCategory[] = [
  "ROOM",
  "DINING",
  "SHOW",
  "TABLE",
  "SPA",
  "GAMING",
  "PROMO",
  "COMP",
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function malformed(field: string): GraphQLRequestError {
  return new GraphQLRequestError("The server returned an unreadable perk voucher.", {
    code: "malformed_response",
    details: { field },
  });
}

function requireText(value: unknown, field: string): string {
  const text = readText(value);
  if (text == null) throw malformed(field);
  return text;
}

/** A voucher without a real instant cannot be presented, so it is rejected. */
function requireInstant(value: unknown, field: string): string {
  const text = requireText(value, field);
  if (Number.isNaN(new Date(text).getTime())) throw malformed(field);
  return text;
}

function isEarnCategory(value: string): value is EarnCategory {
  return EARN_CATEGORIES.some((category) => category === value);
}

function readEarnCategory(value: unknown): EarnCategory {
  const text = requireText(value, "category");
  if (isEarnCategory(text)) return text;
  throw malformed("category");
}

function readStatus(value: unknown): PerkVoucherStatus {
  if (value === "ISSUED" || value === "REDEEMED") return value;
  throw malformed("status");
}

/**
 * Narrows one voucher instead of trusting the generic: a renamed field or a
 * missing token must fail at the boundary, never render "undefined" beside a
 * payable credit.
 */
export function parsePerkVoucher(value: unknown): PerkVoucher {
  const row: Record<string, unknown> = isRecord(value) ? value : {};
  const pointCost = row.pointCost;
  if (typeof pointCost !== "number" || !Number.isFinite(pointCost) || pointCost < 0) {
    throw malformed("pointCost");
  }

  return {
    id: requireText(row.id, "id"),
    perkId: requireText(row.perkId, "perkId"),
    perkName: requireText(row.perkName, "perkName"),
    description: readText(row.description) ?? "",
    category: readEarnCategory(row.category),
    pointCost,
    propertyId: readText(row.propertyId),
    propertyName: readText(row.propertyName),
    memberName: readText(row.memberName) ?? "",
    token: requireText(row.token, "token"),
    expiresAt: requireInstant(row.expiresAt, "expiresAt"),
    status: readStatus(row.status),
    redeemedAt: readText(row.redeemedAt),
  };
}

export function parsePerkVouchers(value: unknown): PerkVoucher[] {
  if (!Array.isArray(value)) {
    throw new GraphQLRequestError("The server returned an unreadable perk voucher list.", {
      code: "malformed_response",
    });
  }
  const rows: readonly unknown[] = value;
  return rows.map((row) => parsePerkVoucher(row));
}

/**
 * Status precedence matters: a voucher staff already redeemed never becomes
 * valid again, even while its signed token is still inside its TTL.
 */
export function perkVoucherState(voucher: PerkVoucher, now: number = Date.now()): PerkVoucherState {
  if (voucher.status === "REDEEMED") return "used";
  const expires = new Date(voucher.expiresAt).getTime();
  return expires <= now ? "expired" : "valid";
}

export async function fetchPerkVouchers(signal?: AbortSignal): Promise<PerkVoucher[]> {
  const data = await graphqlRequest<{ perkVouchers: unknown }>(PERK_VOUCHERS_QUERY, undefined, {
    signal,
  });
  return parsePerkVouchers(data.perkVouchers);
}

/**
 * The voucher as the shared pass-dialog model. A voucher has no issue time, so
 * its expiry stands in for the unused `createdAt` field: `PassDetails` renders
 * the title, token and expiry, never the issue time.
 */
export function perkVoucherView(voucher: PerkVoucher): PassViewData {
  return {
    reservationId: voucher.id,
    title: voucher.perkName,
    createdAt: voucher.expiresAt,
    token: voucher.token,
    expiresAt: voucher.expiresAt,
    usedAt: voucher.redeemedAt,
  };
}
