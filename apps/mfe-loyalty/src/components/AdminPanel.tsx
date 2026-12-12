import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { Button } from "@resort/ui";

import { fetchEarnPreview, loyaltyQueryKeys, setOccupancy } from "../lib/api.js";
import type { Property } from "../lib/api.js";
import { formatMoney, formatPoints } from "../lib/format.js";
import { describeError } from "../lib/graphql.js";
import { boostBandForOccupancy, formatMultiplier } from "../lib/tier.js";
import { badgeStyle, cardStyle, dividerStyle, eyebrowStyle, inputStyle, mutedStyle, sectionTitleStyle, theme } from "../theme.js";

export type AdminPanelProps = {
  propertyId?: string;
  property?: Property;
  role: "PROPERTY_ADMIN" | "GROUP_ADMIN";
};

type Feedback = { kind: "success" | "error"; message: string };

const QUOTE_CENTS = 100_000;

const quoteFields: { key: "basePoints" | "tierBonusPoints" | "boostPoints" | "thresholdBonus" | "totalPoints"; label: string }[] = [
  { key: "basePoints", label: "Base" },
  { key: "tierBonusPoints", label: "Tier bonus" },
  { key: "boostPoints", label: "Boost" },
  { key: "thresholdBonus", label: "Spend threshold" },
  { key: "totalPoints", label: "Total" },
];

export function AdminPanel({ propertyId, property, role }: AdminPanelProps) {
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
    <section style={cardStyle} aria-labelledby="loyalty-admin-title">
      <p style={eyebrowStyle}>Governance</p>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <h2 id="loyalty-admin-title" style={sectionTitleStyle}>
          Property demand boost
        </h2>
        <span style={badgeStyle}>{role === "GROUP_ADMIN" ? "GROUP ADMIN" : "PROPERTY ADMIN"}</span>
      </div>
      <p style={mutedStyle}>
        {property ? `${property.name} · currently ${property.occupancyPct?.toFixed(1) ?? "unknown"}% occupied` : "Resolving property…"}
      </p>

      {!propertyId ? (
        <p style={{ ...mutedStyle, color: theme.danger }}>
          No property is in scope for this session, so occupancy cannot be edited.
        </p>
      ) : null}

      <div style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap" }}>
        <label style={{ display: "grid", gap: 6, fontSize: 12, color: theme.textMuted }}>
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
          variant="primary"
          disabled={!propertyId || !valid || occupancyMutation.isPending}
          onClick={() => {
            if (!valid) return;
            occupancyMutation.mutate(parsed);
          }}
        >
          {occupancyMutation.isPending ? "Saving…" : "Set occupancy"}
        </Button>
        <div style={{ display: "grid", gap: 2, fontSize: 13 }} aria-live="polite">
          <span style={{ color: theme.textMuted, fontSize: 11, letterSpacing: 0.5 }}>ACTIVE BAND</span>
          {band ? (
            <span style={{ fontWeight: 700, color: theme.goldBright }}>
              {band.label} · {formatMultiplier(band.multiplierBps)} points
            </span>
          ) : valid ? (
            <span style={{ color: theme.textMuted }}>≥ 70% · base rate, no boost</span>
          ) : (
            <span style={{ color: theme.textMuted }}>Enter 0–100 to preview</span>
          )}
        </div>
      </div>

      <p style={{ ...mutedStyle, fontSize: 11 }}>
        Ladder: &lt;35% = ×3 Rescue · &lt;50% = ×2 Push · &lt;70% = ×1.5 Fill · highest matching band wins,
        never cumulative.
      </p>

      {feedback ? (
        <p
          role="status"
          aria-live="polite"
          style={{
            margin: 0,
            fontSize: 13,
            color: feedback.kind === "success" ? theme.goldBright : theme.danger,
          }}
        >
          {feedback.message}
        </p>
      ) : null}

      <hr style={dividerStyle} />

      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <Button
          type="button"
          variant="ghost"
          disabled={!propertyId || quote.isPending}
          onClick={() => quote.mutate()}
        >
          {quote.isPending ? "Quoting…" : "Test quote"}
        </Button>
        <p style={{ ...mutedStyle, fontSize: 12, margin: 0 }}>
          ROOM spend of {formatMoney(QUOTE_CENTS)} at the current occupancy, member tier applied.
        </p>
      </div>

      {quote.isError ? (
        <p style={{ ...mutedStyle, color: theme.danger }}>{describeError(quote.error)}</p>
      ) : null}

      {quote.data ? (
        <div style={{ display: "grid", gap: 8 }}>
          <dl
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))",
              gap: 8,
              margin: 0,
            }}
          >
            {quoteFields.map((field) => (
              <div
                key={field.key}
                style={{
                  background: theme.surfaceAlt,
                  borderRadius: 8,
                  border: `1px solid ${theme.border}`,
                  padding: "8px 10px",
                }}
              >
                <dt style={{ fontSize: 11, color: theme.textMuted, letterSpacing: 0.4 }}>
                  {field.label.toUpperCase()}
                </dt>
                <dd
                  style={{
                    margin: 0,
                    fontWeight: 700,
                    fontSize: field.key === "totalPoints" ? 20 : 15,
                    color: field.key === "totalPoints" ? theme.goldBright : theme.text,
                  }}
                >
                  {formatPoints(quote.data[field.key])} pts
                </dd>
              </div>
            ))}
          </dl>
          <p style={mutedStyle}>
            Multiplier {formatMultiplier(quote.data.multiplierBps)} ({quote.data.multiplierBps} bps) · occupancy{" "}
            {quote.data.occupancyPct != null ? `${quote.data.occupancyPct.toFixed(1)}%` : "unknown"}
            {quote.data.boostLabel ? ` · ${quote.data.boostLabel}` : ""}
          </p>
          {quote.data.boostExhausted ? (
            <p style={{ ...mutedStyle, color: theme.goldBright }}>
              Daily boost budget is exhausted — this quote paid the base rate.
            </p>
          ) : null}
        </div>
      ) : null}

      <p
        style={{
          margin: 0,
          fontSize: 12,
          color: theme.goldBright,
          borderLeft: `3px solid ${theme.gold}`,
          paddingLeft: 10,
        }}
      >
        GAMING is never boosted. Demand multipliers apply only to ROOM, DINING, SHOW, TABLE and SPA.
      </p>
    </section>
  );
}
