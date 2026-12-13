import { useMutation, useQueryClient } from "@tanstack/react-query";
import { stepUp } from "@resort/domain";
import { useState } from "react";

import { Badge, Icon, ShadcnButton, Skeleton } from "@resort/ui";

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
 * Flat perk rows separated by hairlines: icon, name and cost on one line with
 * Redeem at the end, so there is no second level to open before redeeming.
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
        message: `${result.perk.name} redeemed · voucher added to Passes.`,
      });
      void queryClient.invalidateQueries({ queryKey: loyaltyQueryKeys.wallet });
      void queryClient.invalidateQueries({ queryKey: loyaltyQueryKeys.ledger });
      void queryClient.invalidateQueries({ queryKey: ["perks"] });
      // The shows remote reads this root key; the new voucher is already there.
      void queryClient.invalidateQueries({ queryKey: loyaltyQueryKeys.perkVouchers });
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
        <div aria-busy="true" style={{ display: "grid", minWidth: 0 }}>
          <span role="status" style={srOnlyStyle}>
            Loading perks…
          </span>
          {[0, 1, 2].map((index) => (
            <div
              key={index}
              aria-hidden="true"
              style={{
                display: "flex",
                alignItems: "center",
                gap: space.md,
                padding: "12px 0",
                borderBottom: index === 2 ? "none" : `1px solid ${color.lineSoft}`,
              }}
            >
              <Skeleton width={18} height={18} radius={999} />
              <div style={{ display: "grid", gap: 6, flex: 1, minWidth: 0 }}>
                <Skeleton width={`${44 + index * 9}%`} height={12} />
                <Skeleton width="30%" height={9} />
              </div>
              <Skeleton width={88} height={36} radius={8} />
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
        <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {perks.map((perk, index) => {
            const short = walletPoints < perk.pointCost;
            const pending = redeem.isPending && redeem.variables?.id === perk.id;
            return (
              <li
                key={perk.id}
                title={perk.description}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: space.md,
                  minWidth: 0,
                  padding: "12px 0",
                  borderBottom: index === perks.length - 1 ? "none" : `1px solid ${color.lineSoft}`,
                }}
              >
                <Icon
                  name={short ? "lock" : "spark"}
                  size={18}
                  color={short ? color.ink400 : color.yellow}
                />
                <div style={{ display: "grid", gap: 2, minWidth: 0, flex: 1 }}>
                  <strong
                    style={{
                      fontFamily: font.body,
                      fontStyle: "normal",
                      fontSize: 14,
                      lineHeight: 1.3,
                      fontWeight: 650,
                      color: color.ink900,
                    }}
                  >
                    {perk.name}
                  </strong>
                  <p style={{ ...type.meta }} className="hd-tabular">
                    {formatPoints(perk.pointCost)} pts
                    {short ? ` · ${formatPoints(perk.pointCost - walletPoints)} short` : ""}
                  </p>
                </div>
                <ShadcnButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={short || redeem.isPending}
                  onClick={() => void confirmAndRedeem(perk)}
                  style={{ flexShrink: 0, minHeight: 44, minWidth: 88, padding: "0 14px" }}
                >
                  {pending ? "Redeeming…" : "Redeem"}
                </ShadcnButton>
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
