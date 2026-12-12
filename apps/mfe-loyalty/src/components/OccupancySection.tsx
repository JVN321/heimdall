import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { Button, Pill } from "@resort/ui";

import { fetchEarnPreview, loyaltyQueryKeys, setOccupancy } from "../lib/api.js";
import type { Property } from "../lib/api.js";
import { formatMoney, formatPoints } from "../lib/format.js";
import { describeError } from "../lib/graphql.js";
import { boostBandForOccupancy, formatMultiplier } from "../lib/tier.js";
import { border, color, dividerStyle, font, inputStyle, radius, space, type } from "../theme.js";
import { Notice } from "./Notice.js";

export type OccupancySectionProps = {
  propertyId?: string;
  property?: Property;
  role: "PROPERTY_ADMIN" | "GROUP_ADMIN";
};

type Feedback = { kind: "success" | "error"; message: string };

const QUOTE_CENTS = 100_000;

const quoteFields: {
  key: "basePoints" | "tierBonusPoints" | "boostPoints" | "thresholdBonus" | "totalPoints";
  label: string;
}[] = [
  { key: "basePoints", label: "Base" },
  { key: "tierBonusPoints", label: "Tier bonus" },
  { key: "boostPoints", label: "Boost" },
  { key: "thresholdBonus", label: "Spend threshold" },
  { key: "totalPoints", label: "Total" },
];

/**
 * Demand-boost control, lifted verbatim from the old inline AdminPanel so the
 * Manage sheet can own the chrome. The role gate lives in `Widget`.
 */
export function OccupancySection({ propertyId, property, role }: OccupancySectionProps) {
  const queryClient = useQueryClient();
  const initialOccupancy = property?.occupancyPct ?? null;
  const [rawOccupancy, setRawOccupancy] = useState<string>(
    initialOccupancy != null ? String(initialOccupancy) : "",
  );
  const [edited, setEdited] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  // Seed the input once the property query resolves, but never clobber typing.
  useEffect(() => {
    if (!edited && initialOccupancy != null) setRawOccupancy(String(initialOccupancy));
  }, [edited, initialOccupancy]);

  const trimmed = rawOccupancy.trim();
  const parsed = trimmed === "" ? Number.NaN : Number(trimmed);
  const valid = Number.isFinite(parsed) && parsed >= 0 && parsed <= 100;
  const band = valid ? boostBandForOccupancy(parsed) : null;

  const occupancyMutation = useMutation({
    mutationFn: (occupancyPct: number) => {
      if (!propertyId) throw new Error("No property in scope");
      return setOccupancy(propertyId, occupancyPct);
    },
    onSuccess: (updated) => {
      setFeedback({
        kind: "success",
        message: `Occupancy set to ${updated.occupancyPct?.toFixed(1) ?? "?"}% at ${updated.name}.`,
      });
      setEdited(false);
      void queryClient.invalidateQueries({ queryKey: loyaltyQueryKeys.properties });
    },
    onError: (error) => setFeedback({ kind: "error", message: describeError(error) }),
  });

  const quote = useMutation({
    mutationFn: () => {
      if (!propertyId) throw new Error("No property in scope");
      return fetchEarnPreview(propertyId, "ROOM", QUOTE_CENTS);
    },
  });

  return (
    <section aria-labelledby="loyalty-admin-title" style={{ display: "grid", gap: space.md, minWidth: 0 }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: space.sm,
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "grid", gap: 4 }}>
          <p style={type.eyebrow}>Admin</p>
          <h3 id="loyalty-admin-title" style={type.sectionTitle}>
            Demand boost
          </h3>
        </div>
        <Pill tone="quiet">{role === "GROUP_ADMIN" ? "Group admin" : "Property admin"}</Pill>
      </div>

      <p style={type.meta}>
        {property
          ? `${property.name} · ${property.occupancyPct?.toFixed(1) ?? "unknown"}% occupied`
          : "Resolving property…"}
      </p>

      {!propertyId ? (
        <Notice tone="error">No property in scope, so occupancy cannot be edited.</Notice>
      ) : null}

      <div
        style={{
          display: "flex",
          gap: space.md,
          alignItems: "flex-end",
          flexWrap: "wrap",
        }}
      >
        <label
          style={{
            display: "grid",
            gap: 6,
            fontFamily: font.body,
            fontSize: 12,
            fontWeight: 600,
            color: color.ink600,
          }}
        >
          Occupancy override (%)
          <input
            type="number"
            min={0}
            max={100}
            step={0.5}
            inputMode="decimal"
            value={rawOccupancy}
            onChange={(event) => {
              setEdited(true);
              setRawOccupancy(event.target.value);
            }}
            style={inputStyle}
            aria-label="Occupancy override percentage"
          />
        </label>
        <Button
          type="button"
          variant="ghost"
          disabled={!propertyId || !valid || occupancyMutation.isPending}
          onClick={() => {
            if (!valid) return;
            occupancyMutation.mutate(parsed);
          }}
        >
          {occupancyMutation.isPending ? "Saving…" : "Set occupancy"}
        </Button>
        <div style={{ display: "grid", gap: 4 }} aria-live="polite">
          <span style={type.eyebrow}>Active band</span>
          {band ? (
            <Pill tone="yellow">
              {band.label} · {formatMultiplier(band.multiplierBps)}
            </Pill>
          ) : (
            <span style={type.meta}>
              {valid ? "70%+ · base rate, no boost" : "Enter 0–100 to preview"}
            </span>
          )}
        </div>
      </div>

      <p style={type.meta}>
        Ladder: &lt;35% = ×3 Rescue · &lt;50% = ×2 Push · &lt;70% = ×1.5 Fill. Highest matching band
        wins, never cumulative.
      </p>

      {feedback ? (
        <Notice tone={feedback.kind} live>
          {feedback.message}
        </Notice>
      ) : null}

      <hr style={dividerStyle} />

      <div style={{ display: "flex", gap: space.md, alignItems: "center", flexWrap: "wrap" }}>
        <Button
          type="button"
          variant="ghost"
          disabled={!propertyId || quote.isPending}
          onClick={() => quote.mutate()}
        >
          {quote.isPending ? "Quoting…" : "Test quote"}
        </Button>
        <p style={{ ...type.meta, margin: 0 }}>
          ROOM spend of {formatMoney(QUOTE_CENTS)} at the current occupancy, member tier applied.
        </p>
      </div>

      {quote.isError ? <Notice tone="error">{describeError(quote.error)}</Notice> : null}

      {quote.data ? (
        <div style={{ display: "grid", gap: space.sm }}>
          <dl
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))",
              gap: space.sm,
              margin: 0,
            }}
          >
            {quoteFields.map((field) => (
              <div
                key={field.key}
                style={{
                  background: "rgba(255, 255, 255, 0.035)",
                  border: border.hairline,
                  borderRadius: radius.soft,
                  padding: "8px 10px",
                  minWidth: 0,
                }}
              >
                <dt style={{ ...type.eyebrow, fontSize: 9 }}>{field.label}</dt>
                <dd
                  className="hd-tabular"
                  style={{
                    margin: 0,
                    fontFamily: font.display,
                    fontWeight: 700,
                    fontSize: field.key === "totalPoints" ? 20 : 15,
                    letterSpacing: "-0.01em",
                    color: color.ink900,
                  }}
                >
                  {formatPoints(quote.data[field.key])} pts
                </dd>
              </div>
            ))}
          </dl>
          <p style={type.meta}>
            Multiplier {formatMultiplier(quote.data.multiplierBps)} ({quote.data.multiplierBps} bps)
            · occupancy{" "}
            {quote.data.occupancyPct != null
              ? `${quote.data.occupancyPct.toFixed(1)}%`
              : "unknown"}
            {quote.data.boostLabel ? ` · ${quote.data.boostLabel}` : ""}
          </p>
          {quote.data.boostExhausted ? (
            <Notice tone="warning">
              Daily boost budget is exhausted — this quote paid the base rate.
            </Notice>
          ) : null}
        </div>
      ) : null}

      <Notice tone="warning">
        GAMING is never boosted. Demand multipliers apply only to ROOM, DINING, SHOW, TABLE and
        SPA.
      </Notice>
    </section>
  );
}
