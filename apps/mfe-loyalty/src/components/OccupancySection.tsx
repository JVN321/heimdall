import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import {
  Badge,
  CardContent,
  Input,
  Label,
  Progress,
  Separator,
  ShadcnButton,
  ShadcnCard,
} from "@resort/ui";

import { fetchEarnPreview, loyaltyQueryKeys, setOccupancy } from "../lib/api.js";
import type { Property } from "../lib/api.js";
import { formatMoney, formatPoints } from "../lib/format.js";
import { describeError } from "../lib/graphql.js";
import { boostBandForOccupancy, formatMultiplier } from "../lib/tier.js";
import { color, font, space, type } from "../theme.js";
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
  { key: "tierBonusPoints", label: "Tier" },
  { key: "boostPoints", label: "Boost" },
  { key: "thresholdBonus", label: "Threshold" },
  { key: "totalPoints", label: "Total" },
];

/**
 * Demand-boost control behind the Manage sheet. The role gate lives in
 * `Widget`; the server is authoritative about the write.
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
    <section
      aria-labelledby="loyalty-admin-title"
      style={{ display: "grid", gap: space.md, minWidth: 0, paddingTop: space.md }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: space.sm,
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "grid", gap: 4, minWidth: 0 }}>
          <p style={type.eyebrow}>Admin</p>
          <h3 id="loyalty-admin-title" style={type.sectionTitle}>
            Demand boost
          </h3>
        </div>
        <Badge variant="quiet">{role === "GROUP_ADMIN" ? "Group admin" : "Property admin"}</Badge>
      </div>

      <p style={type.meta}>
        {property
          ? `${property.name} · ${property.occupancyPct?.toFixed(1) ?? "unknown"}% occupied`
          : "Resolving property…"}
      </p>

      {!propertyId ? (
        <Notice tone="error">No property in scope, so occupancy cannot be edited.</Notice>
      ) : null}

      <ShadcnCard>
        <CardContent style={{ display: "grid", gap: space.md, padding: space.lg }}>
          <div style={{ display: "grid", gap: space.sm }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: space.sm,
              }}
            >
              <Label htmlFor="loyalty-occupancy">Occupancy</Label>
              <Badge variant={band ? "orange" : "quiet"} className="hd-tabular">
                {band ? `${band.label} ${formatMultiplier(band.multiplierBps)}` : "Base rate"}
              </Badge>
            </div>
            <Input
              id="loyalty-occupancy"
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
              aria-label="Occupancy override percentage"
            />
            <Progress
              value={valid ? parsed / 100 : 0}
              tone={band ? "orange" : "green"}
              height={6}
              aria-label="Occupancy level"
            />
            <p style={type.meta}>
              Under 35% ×3 · under 50% ×2 · under 70% ×1.5 · 70%+ base rate.
            </p>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: space.sm }}>
            <ShadcnButton
              type="button"
              variant="default"
              disabled={!propertyId || !valid || occupancyMutation.isPending}
              onClick={() => {
                if (!valid) return;
                occupancyMutation.mutate(parsed);
              }}
            >
              {occupancyMutation.isPending ? "Saving…" : "Set occupancy"}
            </ShadcnButton>
          </div>

          {feedback ? (
            <Notice tone={feedback.kind} live>
              {feedback.message}
            </Notice>
          ) : null}
        </CardContent>
      </ShadcnCard>

      <Separator />

      <div style={{ display: "grid", gap: space.md }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: space.sm,
            flexWrap: "wrap",
          }}
        >
          <p style={{ margin: 0, fontFamily: font.body, fontSize: 13, fontWeight: 650 }}>
            ROOM quote · {formatMoney(QUOTE_CENTS)}
          </p>
          <ShadcnButton
            type="button"
            variant="secondary"
            size="sm"
            disabled={!propertyId || quote.isPending}
            onClick={() => quote.mutate()}
          >
            {quote.isPending ? "Quoting…" : "Test quote"}
          </ShadcnButton>
        </div>

        {quote.isError ? <Notice tone="error">{describeError(quote.error)}</Notice> : null}

        {quote.data ? (
          <div style={{ display: "grid", gap: space.sm }}>
            <dl
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(96px, 1fr))",
                gap: space.sm,
                margin: 0,
              }}
            >
              {quoteFields.map((field) => (
                <ShadcnCard key={field.key} className="hd-ui-card-flat">
                  <CardContent style={{ padding: "9px 10px", display: "grid", gap: 3 }}>
                    <dt style={{ ...type.eyebrow, fontSize: 9 }}>{field.label}</dt>
                    <dd
                      className="hd-tabular"
                      style={{
                        margin: 0,
                        fontFamily: font.display,
                        fontStyle: "normal",
                        fontWeight: 700,
                        fontSize: field.key === "totalPoints" ? 19 : 15,
                        letterSpacing: "-0.01em",
                        color: color.ink900,
                      }}
                    >
                      {formatPoints(quote.data[field.key])}
                    </dd>
                  </CardContent>
                </ShadcnCard>
              ))}
            </dl>
            <p style={type.meta}>
              Multiplier {formatMultiplier(quote.data.multiplierBps)} · occupancy{" "}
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
      </div>

      <Notice tone="warning">
        GAMING is never boosted. Demand multipliers apply only to ROOM, DINING, SHOW, TABLE and SPA.
      </Notice>
    </section>
  );
}
