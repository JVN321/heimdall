import { useMutation, useQueryClient } from "@tanstack/react-query";
import { stepUp } from "@resort/domain";
import { useState } from "react";

import { Badge, CardContent, Icon, ShadcnButton, ShadcnCard, SkeletonCard } from "@resort/ui";

import { loyaltyQueryKeys, redeemPerk } from "../lib/api.js";
import type { Perk } from "../lib/api.js";
import { formatPoints } from "../lib/format.js";
import { createIdempotencyKey, describeError } from "../lib/graphql.js";
import { color, font, space, srOnlyStyle, type } from "../theme.js";
import { Notice } from "./Notice.js";

export type PerksPanelProps = {
  perks: Perk[];
  walletPoints: number;
  isLoading: boolean;
  errorText: string | null;
};

type Feedback = { kind: "success" | "error"; message: string };

/**
 * Horizontal perk scroller: three tiles visible at 390 px, the rest one swipe
 * away. Each tile is the whole affordance — name, price, state — so there is no
 * second level to open before redeeming.
 */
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
        message: `${result.perk.name} redeemed · ${formatPoints(result.pointsSpent)} pts · balance ${formatPoints(result.wallet.points)} pts.`,
      });
      void queryClient.invalidateQueries({ queryKey: loyaltyQueryKeys.wallet });
      void queryClient.invalidateQueries({ queryKey: loyaltyQueryKeys.ledger });
      void queryClient.invalidateQueries({ queryKey: ["perks"] });
    },
    onError: (error) => setFeedback({ kind: "error", message: describeError(error) }),
  });

  const confirmAndRedeem = async (perk: Perk): Promise<void> => {
    setFeedback(null);
    const proof = await stepUp("Confirm your perk redemption");
    if (!proof.ok && proof.method !== "unsupported") {
      setFeedback({
        kind: "error",
        message:
          proof.method === "cancelled"
            ? "Device check cancelled — nothing was redeemed."
            : `Device check failed: ${proof.reason ?? proof.method}. Nothing was redeemed.`,
      });
      return;
    }
    redeem.mutate(perk);
  };

  return (
    <section
      aria-labelledby="loyalty-perks-title"
      style={{ display: "grid", gap: space.md, minWidth: 0 }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: space.sm,
        }}
      >
        <h2 id="loyalty-perks-title" style={type.sectionTitle}>
          Perks
        </h2>
        {perks.length > 0 ? (
          <Badge variant="quiet" className="hd-tabular">
            {perks.length} available
          </Badge>
        ) : null}
      </div>

      {feedback ? (
        <Notice tone={feedback.kind} live>
          {feedback.message}
        </Notice>
      ) : null}
      {isLoading ? (
        <div
          aria-busy="true"
          style={{ display: "flex", gap: space.md, padding: "2px 4px 10px", overflow: "hidden" }}
        >
          <span role="status" style={srOnlyStyle}>
            Loading perks…
          </span>
          {[0, 1, 2].map((index) => (
            <div key={index} style={{ flex: "0 0 calc((100% - 36px) / 3)", minWidth: 92 }}>
              <SkeletonCard lines={2} titleHeight={12} />
            </div>
          ))}
        </div>
      ) : null}
      {errorText ? (
        <p style={{ ...type.meta, color: color.red }} role="alert">
          {errorText}
        </p>
      ) : null}
      {!isLoading && !errorText && perks.length === 0 ? (
        <p style={type.meta}>No perks at this property yet.</p>
      ) : null}

      {perks.length > 0 ? (
        <ul
          className="hd-no-scrollbar"
          aria-label="Perks — scroll for more"
          tabIndex={0}
          style={{
            listStyle: "none",
            margin: 0,
            padding: "2px 4px 10px",
            display: "flex",
            gap: space.md,
            overflowX: "auto",
            scrollSnapType: "x mandatory",
            WebkitOverflowScrolling: "touch",
          }}
        >
          {perks.map((perk) => {
            const short = walletPoints < perk.pointCost;
            const pending = redeem.isPending && redeem.variables?.id === perk.id;
            return (
              <li
                key={perk.id}
                style={{
                  flex: "0 0 calc((100% - 36px) / 3)",
                  minWidth: 92,
                  display: "flex",
                  scrollSnapAlign: "start",
                }}
              >
                <ShadcnCard
                  title={perk.description}
                  style={{ display: "flex", width: "100%", height: "100%" }}
                >
                  <CardContent
                    style={{
                      display: "grid",
                      gap: space.sm,
                      alignContent: "start",
                      width: "100%",
                      padding: space.md,
                    }}
                  >
                    <Icon
                      name={short ? "lock" : "spark"}
                      size={18}
                      color={short ? color.ink400 : color.yellow}
                    />
                    <strong
                      style={{
                        display: "-webkit-box",
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: "vertical",
                        overflow: "hidden",
                        minHeight: 33,
                        fontFamily: font.body,
                        fontStyle: "normal",
                        fontSize: 13,
                        lineHeight: 1.25,
                        fontWeight: 650,
                        color: color.ink900,
                      }}
                    >
                      {perk.name}
                    </strong>
                    <Badge
                      variant={short ? "quiet" : "orange"}
                      className="hd-tabular"
                      style={{ alignSelf: "start", maxWidth: "100%" }}
                    >
                      {formatPoints(perk.pointCost)} pts
                    </Badge>
                    <ShadcnButton
                      type="button"
                      variant={short ? "secondary" : "default"}
                      size="sm"
                      disabled={short || redeem.isPending}
                      onClick={() => void confirmAndRedeem(perk)}
                      style={{ width: "100%", minHeight: 48, padding: 0, fontSize: 12.5 }}
                    >
                      {pending ? "Redeeming…" : "Redeem"}
                    </ShadcnButton>
                    {short ? (
                      <span style={{ ...type.meta, fontSize: 10.5 }}>
                        {formatPoints(perk.pointCost - walletPoints)} short
                      </span>
                    ) : null}
                  </CardContent>
                </ShadcnCard>
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
