import { useEffect, useRef, useState } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";

import { eventsUrl } from "@resort/ui";

import { isRecord } from "./graphql.js";

/** `reconnecting` means the socket dropped and EventSource is retrying itself. */
export type LiveConnection = "connecting" | "live" | "reconnecting";

export type LiveMessage = {
  id: string;
  type: string;
  label: string;
  detail?: string;
  receivedAt: number;
};

export type LiveStream = {
  connection: LiveConnection;
  messages: readonly LiveMessage[];
};

const MAX_MESSAGES = 5;
const MESSAGE_TTL_MS = 8_000;
const MAX_SEEN_EVENT_IDS = 50;

const SSE_OVERRIDE_STORAGE_KEY = "resort.sseUrl.v1";

/**
 * Remotes own their TanStack Query keys; the shell can only match the root
 * segment. `earn-preview` and `earnPreview` both appear in remote code, and
 * `shell` covers the host's own account/property queries.
 */
const INVALIDATED_ROOTS: ReadonlySet<string> = new Set([
  "wallet",
  "ledger",
  "shows",
  "reservations",
  "limits",
  "earnpreview",
  "earn-preview",
  "earn_preview",
  "properties",
  "shell",
  "team",
  "propertyearnings",
  "groupdashboard",
  "auditlogs",
  "propertyreservations",
  "tiers",
  "memberlocks",
  "perkvouchers",
]);

/** Prefixes whose payload carries the owning account; everything else is global. */
const PERSONAL_EVENT_PREFIXES: readonly string[] = ["wallet.", "reservation.", "limit.", "perk."];

const EVENT_LABELS: Readonly<Record<string, string>> = {
  "wallet.credited": "Points credited",
  "wallet.debited": "Points redeemed",
  "reservation.created": "Reservation confirmed",
  "reservation.checked_in": "Reservation checked in",
  "reservation.cancelled": "Reservation cancelled",
  "limit.updated": "Play limits updated",
  "limit.locked": "Play limit locked",
  "property.occupancy_changed": "Occupancy updated",
  "property.created": "Property added",
  "property.updated": "Property updated",
  "property.deleted": "Property deleted",
  "property.offer_updated": "Coins offer updated",
  "show.created": "New venue added",
  "show.updated": "Venue updated",
  "show.deleted": "Venue removed",
  "wallet.topup": "Wallet topped up",
  "wallet.spent": "Stored value spent",
  "wallet.refunded": "Stored value refunded",
  "limit.unlocked": "Play limit unlocked",
  "tier.config_updated": "Tier program updated",
  "account.created": "New member joined",
  "account.updated": "Team member updated",
  "account.status_changed": "Team access changed",
  "account.deleted": "Team member removed",
  "account.password_changed": "Password changed",
  "account.profile_updated": "Profile updated",
  "perk.voucher_issued": "Perk voucher issued",
  "perk.voucher_redeemed": "Perk voucher redeemed",
};

declare global {
  interface Window {
    /** Runtime SSE override for a shell served from a different origin. */
    __RESORT_SSE_URL__?: string;
  }
}

type EventEnvelope = {
  type: string;
  payload: unknown;
  eventId?: string;
};

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

/** Accepts the `{ type, payload }` frame written by `sse-fanout`; ignores junk. */
export function parseEventFrame(data: unknown): EventEnvelope | null {
  if (typeof data !== "string") return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(data);
  } catch {
    return null;
  }
  if (!isRecord(parsed)) return null;
  const type = nonEmptyString(parsed.type);
  if (!type) return null;
  return { type, payload: parsed.payload };
}

function payloadAccountId(payload: unknown): string | undefined {
  if (!isRecord(payload)) return undefined;
  return typeof payload.accountId === "string" ? payload.accountId : undefined;
}

function isPersonalEvent(type: string): boolean {
  return PERSONAL_EVENT_PREFIXES.some((prefix) => type.startsWith(prefix));
}

function numericField(payload: unknown, key: string): number | undefined {
  if (!isRecord(payload)) return undefined;
  const value = payload[key];
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

export function describeEvent(event: EventEnvelope): { label: string; detail?: string } {
  const label = EVENT_LABELS[event.type] ?? event.type;
  const points = numericField(event.payload, "points");

  switch (event.type) {
    case "wallet.credited":
      return { label, detail: points === undefined ? undefined : `+${points.toLocaleString()} points` };
    case "wallet.debited":
      return {
        label,
        detail: points === undefined ? undefined : `-${points.toLocaleString()} points`,
      };
    case "reservation.created": {
      const seats = numericField(event.payload, "seats");
      return {
        label,
        detail: seats === undefined ? undefined : `${seats} ${seats === 1 ? "seat" : "seats"} reserved`,
      };
    }
    case "reservation.checked_in": {
      const earned = numericField(event.payload, "pointsEarned");
      return {
        label,
        detail: earned === undefined ? undefined : `+${earned.toLocaleString()} points earned`,
      };
    }
    case "limit.locked":
      return { label, detail: "Daily cap reached — top-ups are locked." };
    case "limit.unlocked":
      return { label, detail: "Support cleared the lock and today's spend." };
    case "property.occupancy_changed": {
      const occupancy = numericField(event.payload, "occupancyPct");
      return {
        label,
        detail: occupancy === undefined ? undefined : `${occupancy}% occupancy at this property`,
      };
    }
    case "property.offer_updated": {
      const coins = numericField(event.payload, "coinsPerDollar");
      const boost = numericField(event.payload, "boostMultiplier");
      const parts: string[] = [];
      if (coins !== undefined) parts.push(`${coins} coins / ₹1`);
      if (boost !== undefined && boost > 1) parts.push(`${boost}× boost`);
      return { label, detail: parts.length > 0 ? parts.join(" · ") : undefined };
    }
    default:
      return { label };
  }
}

/** Runtime values keep the demo portable; native uses the shared transport. */
export function resolveEventsUrl(): string {
  if (typeof window === "undefined") return "/events";
  const injected = nonEmptyString(window.__RESORT_SSE_URL__);
  if (injected) return injected;
  try {
    const stored = nonEmptyString(window.localStorage.getItem(SSE_OVERRIDE_STORAGE_KEY));
    if (stored) return stored;
  } catch {
    // Blocked storage must not take the live feed down with it.
  }
  return eventsUrl();
}

export function invalidateRemoteQueries(queryClient: QueryClient): void {
  // Remotes own their keys: the broad sweep catches anything the shell cannot
  // name, and the predicate keeps the seven domain roots warm immediately.
  void queryClient.invalidateQueries();
  void queryClient.invalidateQueries({
    predicate: (query) => {
      const [root] = query.queryKey;
      return typeof root === "string" && INVALIDATED_ROOTS.has(root.toLowerCase());
    },
  });
}

let messageSeq = 0;

function nextMessageId(): string {
  messageSeq += 1;
  return `live-${Date.now()}-${messageSeq}`;
}

/**
 * Consumes the global SSE broadcast.
 *
 * `sse-fanout` sends every account's frames to every client, so personal
 * events are dropped unless their payload belongs to the signed-in account.
 * The feed is opened only while an account exists (the login screen never
 * mounts this hook) and EventSource owns reconnection; the effect never
 * recreates a socket on render.
 */
export function useLiveEvents(accountId: string | undefined): LiveStream {
  const queryClient = useQueryClient();
  const [connection, setConnection] = useState<LiveConnection>("connecting");
  const [messages, setMessages] = useState<LiveMessage[]>([]);
  const timers = useRef(new Map<string, number>());
  const seenEventIds = useRef<Set<string>>(new Set());
  const seenEventOrder = useRef<string[]>([]);

  useEffect(() => {
    if (!accountId) return;

    let disposed = false;
    setConnection("connecting");
    const source = new EventSource(resolveEventsUrl());

    const remember = (eventId: string | undefined): boolean => {
      if (!eventId) return true;
      if (seenEventIds.current.has(eventId)) return false;
      seenEventIds.current.add(eventId);
      seenEventOrder.current.push(eventId);
      if (seenEventOrder.current.length > MAX_SEEN_EVENT_IDS) {
        const oldest = seenEventOrder.current.shift();
        if (oldest) seenEventIds.current.delete(oldest);
      }
      return true;
    };

    source.onopen = () => {
      if (!disposed) setConnection("live");
    };
    source.onerror = () => {
      // The browser retries on the server's `retry:` hint; the UI just
      // reports the degraded feed instead of recreating sockets.
      if (!disposed) setConnection("reconnecting");
    };
    source.onmessage = (event) => {
      if (disposed) return;
      const frame = parseEventFrame(event.data);
      if (!frame) return;
      if (isPersonalEvent(frame.type) && payloadAccountId(frame.payload) !== accountId) return;
      if (!remember(nonEmptyString(event.lastEventId))) return;

      invalidateRemoteQueries(queryClient);
      const { label, detail } = describeEvent(frame);
      const message: LiveMessage = {
        id: nextMessageId(),
        type: frame.type,
        label,
        ...(detail === undefined ? {} : { detail }),
        receivedAt: Date.now(),
      };
      setMessages((current) => [...current, message].slice(-MAX_MESSAGES));

      const timer = window.setTimeout(() => {
        setMessages((current) => current.filter((entry) => entry.id !== message.id));
        timers.current.delete(message.id);
      }, MESSAGE_TTL_MS);
      timers.current.set(message.id, timer);
    };

    return () => {
      disposed = true;
      source.close();
      for (const timer of timers.current.values()) window.clearTimeout(timer);
      timers.current.clear();
    };
  }, [accountId, queryClient]);

  return { connection, messages };
}
