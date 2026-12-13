import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Badge, Input, Label, ShadcnButton } from "@resort/ui";

import { balancesQueryKey } from "../lib/balances.js";
import { formatCents } from "../lib/format.js";
import { createIdempotencyKey, describeError } from "../lib/graphql.js";
import { isCapReached, topUp, topUpBlockReason, type PlayLimits } from "../lib/limits.js";
import {
  hintStyle,
  palette,
  sectionHeadingStyle,
  sectionLabelStyle,
  sectionStyle,
  subtitleStyle,
} from "../theme.js";
import type { NoticeTone } from "./LockBanner.js";

type TopUpPanelProps = {
  limits: PlayLimits;
  onNotice: (tone: NoticeTone, text: string) => void;
};

/**
 * Real stored-value top-up. The server checks the group-wide lock/cap inside
 * the same transaction that writes the top-up and the outbox row, so this panel
 * mirrors the rule without ever being the source of truth. Flat section with
 * a hairline divider; the input keeps its border from the primitive.
 */
export function TopUpPanel({ limits, onNotice }: TopUpPanelProps) {
  const blocked = topUpBlockReason(limits) !== null;
  const queryClient = useQueryClient();
  const [dollars, setDollars] = useState("25");
  const [cashBalanceCents, setCashBalanceCents] = useState<number | null>(null);

  const blockedCopy = limits.locked
    ? "Account locked by support."
    : isCapReached(limits)
      ? "Daily cap reached."
      : "Under today's cap.";

  const topUpMutation = useMutation({
    mutationFn: (amountCents: number) => topUp(amountCents, createIdempotencyKey()),
    onSuccess: (result) => {
      setCashBalanceCents(result.cashBalanceCents);
      // The balances card reads the same wallet row; refresh it from the server
      // instead of trusting the local echo.
      void queryClient.invalidateQueries({ queryKey: balancesQueryKey });
      onNotice(
        "success",
        `Added ${formatCents(result.amountCents)}. Cash balance ${formatCents(result.cashBalanceCents)}.`,
      );
    },
    onError: (error) => {
      onNotice("danger", `Top-up failed. ${describeError(error)}`);
    },
  });

  const parsedDollars = Number.parseFloat(dollars);
  const amountCents = Number.isFinite(parsedDollars) ? Math.round(parsedDollars * 100) : 0;
  const validAmount = amountCents >= 100 && amountCents <= 500_000;

  return (
    <section
      aria-labelledby="limits-topup-heading"
      style={{ ...sectionStyle, display: "grid", gap: 12 }}
    >
      <div style={{ display: "grid", gap: 2 }}>
        <p style={sectionLabelStyle}>Stored value</p>
        <h3 id="limits-topup-heading" style={sectionHeadingStyle}>
          Wallet top-up
        </h3>
        <p style={{ ...subtitleStyle, fontSize: 13 }}>
          Spent today {formatCents(limits.spentTodayCents)}
          {limits.dailyCapCents === null
            ? " · no cap"
            : ` of ${formatCents(limits.dailyCapCents)}`}
        </p>
      </div>

      <div style={{ display: "grid", gap: 12 }}>
        <Label htmlFor="top-up-amount" style={{ display: "grid", gap: 6 }}>
          Amount (₹)
          <Input
            id="top-up-amount"
            inputMode="decimal"
            value={dollars}
            onChange={(event) => setDollars(event.target.value)}
            disabled={blocked || topUpMutation.isPending}
            style={blocked ? { opacity: 0.55 } : undefined}
          />
        </Label>

        <ShadcnButton
          type="button"
          variant="secondary"
          disabled={blocked || !validAmount || topUpMutation.isPending}
          onClick={() => {
            if (blocked) {
              onNotice("danger", `Top-up blocked. ${blockedCopy}`);
              return;
            }
            topUpMutation.mutate(amountCents);
          }}
          style={{ width: "100%" }}
        >
          {topUpMutation.isPending
            ? "Adding…"
            : blocked
              ? "Top-up blocked"
              : `Add ${formatCents(validAmount ? amountCents : 0)}`}
        </ShadcnButton>

        <div role="status" style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Badge variant={blocked ? "red" : "success"}>{blocked ? "Blocked" : "Allowed"}</Badge>
          <span style={{ ...hintStyle, color: palette.inkSoft }}>{blockedCopy}</span>
        </div>

        {cashBalanceCents !== null ? (
          <p style={{ ...hintStyle, color: palette.ink, fontSize: 13 }}>
            Cash balance <strong>{formatCents(cashBalanceCents)}</strong>
          </p>
        ) : null}
      </div>
    </section>
  );
}
