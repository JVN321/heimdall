import { formatCentsCompact, formatPoints, formatTier } from "./format.js";
import { GraphQLRequestError, graphqlRequest, isRecord } from "./graphql.js";
import { limitsQueryKey } from "./limits.js";

/**
 * Mirrors the `PlayForecast` object in the web BFF schema. Every projection is
 * nullable because the server refuses to invent a pace: without a rate or a cap
 * there is no "when", and without a cap there are no points at cap either.
 */
export type Forecast = {
  /** Recorded floor spend in the server's rate window, in paise per hour. */
  spendRateCentsPerHour: number;
  rateWindowMinutes: number;
  spentTodayCents: number;
  dailyCapCents: number | null;
  remainingCents: number | null;
  minutesToCap: number | null;
  /** ISO DateTime; kept as text so the clock renders in the device's zone. */
  projectedCapAt: string | null;
  additionalPointsAtCap: number | null;
  projectedPoints: number | null;
  projectedTier: string | null;
  currentTier: string;
  nextTier: string | null;
  pointsToNextTier: number;
  averageVisitPoints: number;
  estimatedVisitsToNextTier: number | null;
};

/**
 * Child of `["limits", accountId]`, so the spend and cap mutations that
 * invalidate the limits prefix refresh the forecast without a fourth key
 * hierarchy to keep in sync.
 */
export function forecastQueryKey(accountId?: string) {
  return [...limitsQueryKey(accountId), "forecast"] as const;
}

const FORECAST_SELECTION = `spendRateCentsPerHour rateWindowMinutes spentTodayCents dailyCapCents
  remainingCents minutesToCap projectedCapAt additionalPointsAtCap projectedPoints projectedTier
  currentTier nextTier pointsToNextTier averageVisitPoints estimatedVisitsToNextTier`;

const FORECAST_QUERY = `query PlayForecast {
  playForecast { ${FORECAST_SELECTION} }
}`;

function invalidPayload(): GraphQLRequestError {
  return new GraphQLRequestError("The server returned an unexpected forecast payload.", {
    code: "invalid_payload",
  });
}

function readNullableInt(record: Record<string, unknown>, field: string): number | null {
  const value = record[field];
  if (value === null) return null;
  if (typeof value === "number" && Number.isInteger(value)) return value;
  throw invalidPayload();
}

function readInt(record: Record<string, unknown>, field: string): number {
  const value = readNullableInt(record, field);
  if (value === null) throw invalidPayload();
  return value;
}

function readString(record: Record<string, unknown>, field: string): string {
  const value = record[field];
  if (typeof value !== "string" || value.length === 0) throw invalidPayload();
  return value;
}

function readNullableString(record: Record<string, unknown>, field: string): string | null {
  if (record[field] === null) return null;
  return readString(record, field);
}

function readNullableIso(record: Record<string, unknown>, field: string): string | null {
  const value = record[field];
  if (value === null) return null;
  if (typeof value !== "string" || Number.isNaN(Date.parse(value))) throw invalidPayload();
  return value;
}

/**
 * Strict at the boundary: a projection that silently renders as `NaN` or
 * `Invalid Date` is worse than an error the card can show as unavailable.
 */
export function parseForecast(value: unknown): Forecast {
  if (!isRecord(value)) throw invalidPayload();
  return {
    spendRateCentsPerHour: readInt(value, "spendRateCentsPerHour"),
    rateWindowMinutes: readInt(value, "rateWindowMinutes"),
    spentTodayCents: readInt(value, "spentTodayCents"),
    dailyCapCents: readNullableInt(value, "dailyCapCents"),
    remainingCents: readNullableInt(value, "remainingCents"),
    minutesToCap: readNullableInt(value, "minutesToCap"),
    projectedCapAt: readNullableIso(value, "projectedCapAt"),
    additionalPointsAtCap: readNullableInt(value, "additionalPointsAtCap"),
    projectedPoints: readNullableInt(value, "projectedPoints"),
    projectedTier: readNullableString(value, "projectedTier"),
    currentTier: readString(value, "currentTier"),
    nextTier: readNullableString(value, "nextTier"),
    pointsToNextTier: readInt(value, "pointsToNextTier"),
    averageVisitPoints: readInt(value, "averageVisitPoints"),
    estimatedVisitsToNextTier: readNullableInt(value, "estimatedVisitsToNextTier"),
  };
}

/** Reads the signed-in member's forecast; the BFF rejects anonymous callers. */
export async function fetchPlayForecast(signal?: AbortSignal): Promise<Forecast> {
  const data = await graphqlRequest(FORECAST_QUERY, undefined, { signal });
  return parseForecast(data["playForecast"]);
}

/** `2h 10m`, `45m`, `1h`: zero minutes are dropped, never printed as `2h 0m`. */
export function formatDuration(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const hours = Math.floor(total / 60);
  const remainder = total % 60;
  if (hours === 0) return `${remainder}m`;
  if (remainder === 0) return `${hours}h`;
  return `${hours}h ${remainder}m`;
}

/** Local wall clock, 24-hour: `21:40`. */
export function formatClockTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "--:--";
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

export type ForecastState = "pace" | "no-rate" | "no-cap" | "reached";

export type ForecastSegment = { text: string; strong: boolean };

export type ForecastLine = {
  id: "pace" | "points" | "next-tier";
  segments: ForecastSegment[];
};

export type ForecastCopy = { state: ForecastState; lines: ForecastLine[] };

/** The sentences the card prints, joined without markup; used by tests and a11y. */
export function lineText(line: ForecastLine): string {
  return line.segments.map((segment) => segment.text).join("");
}

export const FORECAST_HINT =
  "Estimates use recorded spend from the last hour and your recent earning history.";

function sentence(text: string): ForecastSegment[] {
  return [{ text, strong: false }];
}

function money(cents: number): ForecastSegment {
  return { text: formatCentsCompact(cents), strong: true };
}

/**
 * The server returns `minutesToCap = 0` once the cap or the lock is hit, so the
 * reached state is decided from the numbers as well as the flag: a stale
 * `locked=false` must never promise a cap window that cannot happen.
 */
export function forecastState(forecast: Forecast, locked = false): ForecastState {
  if (
    locked ||
    (forecast.remainingCents !== null && forecast.remainingCents <= 0) ||
    forecast.minutesToCap === 0
  ) {
    return "reached";
  }
  if (forecast.dailyCapCents === null) return "no-cap";
  if (forecast.spendRateCentsPerHour <= 0) return "no-rate";
  return "pace";
}

function paceLine(forecast: Forecast): ForecastLine {
  const spent = money(forecast.spentTodayCents);
  const rate = money(forecast.spendRateCentsPerHour);
  const cap = money(forecast.dailyCapCents ?? 0);

  if (forecast.projectedCapAt === null || forecast.minutesToCap === null) {
    return {
      id: "pace",
      segments: [
        { text: "At your current pace (", strong: false },
        spent,
        { text: " spent · ", strong: false },
        rate,
        { text: "/hour) you're closing in on your ", strong: false },
        cap,
        { text: " daily limit.", strong: false },
      ],
    };
  }

  return {
    id: "pace",
    segments: [
      { text: "At your current pace (", strong: false },
      spent,
      { text: " spent · ", strong: false },
      rate,
      { text: "/hour) you'll reach your ", strong: false },
      cap,
      { text: " daily limit around ", strong: false },
      { text: formatClockTime(forecast.projectedCapAt), strong: true },
      { text: " — about ", strong: false },
      { text: formatDuration(forecast.minutesToCap), strong: true },
      { text: " from now.", strong: false },
    ],
  };
}

/**
 * Only rendered when the server could project both figures. The tier word alone
 * reads cleanest after the separator; "moves to" appears only when the tier
 * actually changes, so a flat tier never claims a promotion.
 */
function pointsLine(forecast: Forecast): ForecastLine | null {
  const added = forecast.additionalPointsAtCap;
  const total = forecast.projectedPoints;
  const tier = forecast.projectedTier;
  if (added === null || total === null || tier === null) return null;

  const segments: ForecastSegment[] = [
    { text: "Estimated loyalty points by then: ", strong: false },
    { text: `+${formatPoints(added)}`, strong: true },
    { text: " (≈ ", strong: false },
    { text: formatPoints(total), strong: true },
    { text: " total) · ", strong: false },
  ];
  if (tier !== forecast.currentTier) segments.push({ text: "moves to ", strong: false });
  segments.push({ text: formatTier(tier), strong: true }, { text: ".", strong: false });
  return { id: "points", segments };
}

/** Hidden without a next rung or without enough history to estimate a visit. */
function nextTierLine(forecast: Forecast): ForecastLine | null {
  if (forecast.nextTier === null) return null;

  const segments: ForecastSegment[] = [
    { text: "You need ", strong: false },
    { text: formatPoints(forecast.pointsToNextTier), strong: true },
    { text: " more points for ", strong: false },
    { text: formatTier(forecast.nextTier), strong: true },
  ];

  const visits = forecast.estimatedVisitsToNextTier;
  if (visits !== null && visits > 0) {
    segments.push(
      { text: ". At your recent play rate that is roughly ", strong: false },
      { text: `${formatPoints(visits)} ${visits === 1 ? "visit" : "visits"}`, strong: true },
    );
  }

  segments.push({ text: ".", strong: false });
  return { id: "next-tier", segments };
}

/**
 * Pure copy resolution for the card. The state decides the first line; the
 * next-tier line is independent of the cap, so it survives every state.
 */
export function forecastCopy(forecast: Forecast, locked = false): ForecastCopy {
  const state = forecastState(forecast, locked);
  const lines: ForecastLine[] = [];

  if (state === "pace") {
    lines.push(paceLine(forecast));
    const points = pointsLine(forecast);
    if (points) lines.push(points);
  } else if (state === "reached") {
    lines.push({
      id: "pace",
      segments: sentence("Your daily limit is reached. Staff can unlock the account."),
    });
  } else if (state === "no-cap") {
    lines.push({
      id: "pace",
      segments: sentence("Set a daily cap to forecast when you'd reach it."),
    });
  } else {
    lines.push({
      id: "pace",
      segments: sentence("Record a floor spend to see your pace."),
    });
  }

  const nextTier = nextTierLine(forecast);
  if (nextTier) lines.push(nextTier);

  return { state, lines };
}
