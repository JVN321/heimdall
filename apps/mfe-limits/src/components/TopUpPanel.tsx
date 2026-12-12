import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  Badge,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  ShadcnButton,
  ShadcnCard,
} from "@resort/ui";

import { formatCents } from "../lib/format.js";
import { createIdempotencyKey, describeError } from "../lib/graphql.js";
import { isCapReached, topUp, topUpBlockReason, type PlayLimits } from "../lib/limits.js";
import { hintStyle, palette, sectionLabelStyle } from "../theme.js";
import type { NoticeTone } from "./LockBanner.js";

type TopUpPanelProps = {
  limits: PlayLimits;
  onNotice: (tone: NoticeTone, text: string) => void;
};

/**
 * Real stored-value top-up. The server checks the group-wide lock/cap inside
 * the same transaction that writes the top-up and the outbox row, so this panel
 * mirrors the rule without ever being the source of truth.
 */
export function TopUpPanel({ limits, onNotice }: TopUpPanelProps) {
  const blocked = topUpBlockReason(limits) !== null;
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
    <ShadcnCard className="hd-ui-card-flat" aria-labelledby="limits-topup-heading">
      <CardHeader>
        <p style={sectionLabelStyle}>Stored value</p>
        <CardTitle id="limits-topup-heading">Wallet top-up</CardTitle>
        <CardDescription>
          Spent today {formatCents(limits.spentTodayCents)}
          {limits.dailyCapCents === null
            ? " · no cap"
            : ` of ${formatCents(limits.dailyCapCents)}`}
        </CardDescription>
      </CardHeader>

      <CardContent style={{ display: "grid", gap: 12 }}>
        <Label htmlFor="top-up-amount" style={{ display: "grid", gap: 6 }}>
          Amount (USD)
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
      </CardContent>
    </ShadcnCard>
  );
}
