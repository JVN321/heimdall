import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { Button } from "@resort/ui";

import { loyaltyQueryKeys, redeemPerk } from "../lib/api.js";
import type { Perk } from "../lib/api.js";
import { formatPoints } from "../lib/format.js";
import { createIdempotencyKey, describeError } from "../lib/graphql.js";
import { badgeStyle, cardStyle, mutedStyle, sectionTitleStyle, theme } from "../theme.js";

export type PerksPanelProps = {
  perks: Perk[];
  walletPoints: number;
  isLoading: boolean;
  errorText: string | null;
};

type Feedback = { kind: "success" | "error"; message: string };

export function PerksPanel({ perks, walletPoints, isLoading, errorText }: PerksPanelProps) {
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const redeem = useMutation({
    // One key per click: the server replays a retry instead of redeeming twice.
    mutationFn: (perk: Perk) => redeemPerk(perk.id, createIdempotencyKey()),
    onMutate: () => setFeedback(null),
    onSuccess: (result) => {
      setFeedback({
        kind: "success",
        message: `${result.perk.name} redeemed for ${formatPoints(result.pointsSpent)} pts · balance ${formatPoints(result.wallet.points)} pts.`,
      });
      void queryClient.invalidateQueries({ queryKey: loyaltyQueryKeys.wallet });
      void queryClient.invalidateQueries({ queryKey: loyaltyQueryKeys.ledger });
      void queryClient.invalidateQueries({ queryKey: ["perks"] });
    },
    onError: (error) => setFeedback({ kind: "error", message: describeError(error) }),
  });

  return (
    <section style={cardStyle} aria-labelledby="loyalty-perks-title">
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
        <h2 id="loyalty-perks-title" style={sectionTitleStyle}>
          Perks
        </h2>
        <span style={{ ...mutedStyle, fontSize: 11, alignSelf: "center" }}>
          Balance {formatPoints(walletPoints)} pts
        </span>
      </div>

      {feedback ? (
        <p
          role="status"
          aria-live="polite"
          style={{
            margin: 0,
            fontSize: 13,
            padding: "8px 10px",
            borderRadius: 8,
            border: `1px solid ${feedback.kind === "success" ? theme.gold : theme.danger}`,
            color: feedback.kind === "success" ? theme.goldBright : theme.danger,
            background: theme.bg,
          }}
        >
          {feedback.message}
        </p>
      ) : null}

      {isLoading ? <p style={mutedStyle}>Loading perks…</p> : null}
      {errorText ? <p style={{ ...mutedStyle, color: theme.danger }}>{errorText}</p> : null}
      {!isLoading && !errorText && perks.length === 0 ? (
        <p style={mutedStyle}>No perks are available for this property yet.</p>
      ) : null}

      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 10 }}>
        {perks.map((perk) => {
          const short = walletPoints < perk.pointCost;
          const pending = redeem.isPending && redeem.variables?.id === perk.id;
          return (
            <li
              key={perk.id}
              style={{
                display: "flex",
                gap: 12,
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                background: theme.surfaceAlt,
                border: `1px solid ${theme.border}`,
                borderRadius: 10,
                padding: "10px 12px",
              }}
            >
              <div style={{ display: "grid", gap: 3, minWidth: 0, flex: "1 1 180px" }}>
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <strong style={{ fontSize: 14 }}>{perk.name}</strong>
                  <span style={{ ...badgeStyle, borderColor: theme.border, color: theme.textMuted }}>
                    {perk.category}
                  </span>
                  {perk.propertyId === null ? (
                    <span style={{ ...mutedStyle, fontSize: 11 }}>Group-wide</span>
                  ) : null}
                </div>
                <p style={{ ...mutedStyle, fontSize: 12 }}>{perk.description}</p>
              </div>
              <div style={{ display: "grid", gap: 4, justifyItems: "end" }}>
                <span style={{ fontWeight: 700, color: theme.goldBright, fontSize: 14 }}>
                  {formatPoints(perk.pointCost)} pts
                </span>
                <Button
                  type="button"
                  variant="primary"
                  disabled={short || redeem.isPending}
                  onClick={() => redeem.mutate(perk)}
                  style={{ fontSize: 12, padding: "0.4rem 0.8rem" }}
                >
                  {pending ? "Redeeming…" : "Redeem"}
                </Button>
                {short ? (
                  <span style={{ ...mutedStyle, fontSize: 11 }}>
                    {formatPoints(perk.pointCost - walletPoints)} pts short
                  </span>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
