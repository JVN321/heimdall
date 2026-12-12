import type { EarnCategory, EntryType, LedgerSource, Tier } from "@resort/contracts";

import { graphqlRequest } from "./graphql.js";

/**
 * Response types mirror `apps/bff-web/src/graphql/schema.ts`. The server is the
 * contract owner; keep these in sync with the BFF, never invent fields.
 */

export type Wallet = {
  points: number;
  tier: Tier;
  tierCredits: number;
  version: number;
};

export type LedgerEntry = {
  id: string;
  points: number;
  source: LedgerSource;
  entryType: EntryType;
  multiplierBps: number;
  moneyCents: number | null;
  createdAt: string;
};

export type Perk = {
  id: string;
  propertyId: string | null;
  name: string;
  description: string;
  category: EarnCategory;
  pointCost: number;
  active: boolean;
};

export type Property = {
  id: string;
  slug: string;
  name: string;
  occupancyPct: number | null;
};

export type EarnQuote = {
  basePoints: number;
  tierBonusPoints: number;
  boostPoints: number;
  thresholdBonus: number;
  totalPoints: number;
  multiplierBps: number;
  boostLabel: string | null;
  boostExhausted: boolean;
  occupancyPct: number | null;
};

export type RedeemResult = {
  perk: { id: string; name: string; pointCost: number };
  wallet: Wallet;
  pointsSpent: number;
};

/** Root-level keys so the shell's SSE listener can invalidate the same caches. */
export const loyaltyQueryKeys = {
  wallet: ["wallet"] as const,
  ledger: ["ledger"] as const,
  perks: (propertyId: string | null | undefined) => ["perks", propertyId ?? "all"] as const,
  properties: ["properties"] as const,
};

export const LEDGER_LIMIT = 10;

const WALLET_QUERY = `query LoyaltyWallet {
  wallet { points tier tierCredits version }
}`;

const LEDGER_QUERY = `query LoyaltyLedger($limit: Int) {
  ledger(limit: $limit) {
    id
    points
    source
    entryType
    multiplierBps
    moneyCents
    createdAt
  }
}`;

const PERKS_QUERY = `query LoyaltyPerks($propertyId: ID) {
  perks(propertyId: $propertyId) {
    id
    propertyId
    name
    description
    category
    pointCost
    active
  }
}`;

const PROPERTIES_QUERY = `query LoyaltyProperties {
  properties { id slug name occupancyPct }
}`;

const REDEEM_PERK_MUTATION = `mutation RedeemPerk($perkId: ID!) {
  redeemPerk(perkId: $perkId) {
    pointsSpent
    perk { id name pointCost }
    wallet { points tier tierCredits version }
  }
}`;

const SET_OCCUPANCY_MUTATION = `mutation SetOccupancy($propertyId: ID!, $occupancyPct: Float!) {
  setOccupancy(propertyId: $propertyId, occupancyPct: $occupancyPct) {
    id
    slug
    name
    occupancyPct
  }
}`;

const EARN_PREVIEW_QUERY = `query EarnPreview($propertyId: ID!, $category: EarnCategory!, $amountCents: Int!) {
  earnPreview(propertyId: $propertyId, category: $category, amountCents: $amountCents) {
    basePoints
    tierBonusPoints
    boostPoints
    thresholdBonus
    totalPoints
    multiplierBps
    boostLabel
    boostExhausted
    occupancyPct
  }
}`;

export async function fetchWallet(signal?: AbortSignal): Promise<Wallet> {
  const data = await graphqlRequest<{ wallet: Wallet }>(WALLET_QUERY, undefined, { signal });
  return data.wallet;
}

export async function fetchLedger(signal?: AbortSignal): Promise<LedgerEntry[]> {
  const data = await graphqlRequest<{ ledger: LedgerEntry[] }>(
    LEDGER_QUERY,
    { limit: LEDGER_LIMIT },
    { signal },
  );
  return data.ledger;
}

export async function fetchPerks(
  propertyId: string | null | undefined,
  signal?: AbortSignal,
): Promise<Perk[]> {
  const data = await graphqlRequest<{ perks: Perk[] }>(
    PERKS_QUERY,
    { propertyId: propertyId ?? null },
    { signal },
  );
  return data.perks;
}

export async function fetchProperties(signal?: AbortSignal): Promise<Property[]> {
  const data = await graphqlRequest<{ properties: Property[] }>(PROPERTIES_QUERY, undefined, {
    signal,
  });
  return data.properties;
}

export async function redeemPerk(perkId: string, idempotencyKey: string): Promise<RedeemResult> {
  const data = await graphqlRequest<{ redeemPerk: RedeemResult }>(
    REDEEM_PERK_MUTATION,
    { perkId },
    { idempotencyKey },
  );
  return data.redeemPerk;
}

export async function setOccupancy(propertyId: string, occupancyPct: number): Promise<Property> {
  const data = await graphqlRequest<{ setOccupancy: Property }>(SET_OCCUPANCY_MUTATION, {
    propertyId,
    occupancyPct,
  });
  return data.setOccupancy;
}

export async function fetchEarnPreview(
  propertyId: string,
  category: EarnCategory,
  amountCents: number,
  signal?: AbortSignal,
): Promise<EarnQuote> {
  const data = await graphqlRequest<{ earnPreview: EarnQuote }>(
    EARN_PREVIEW_QUERY,
    { propertyId, category, amountCents },
    { signal },
  );
  return data.earnPreview;
}
