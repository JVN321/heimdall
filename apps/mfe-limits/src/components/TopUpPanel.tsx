import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@resort/ui";

import { formatCents } from "../lib/format.js";
import { createIdempotencyKey, describeError } from "../lib/graphql.js";
import {
  isCapReached,
  topUp,
  topUpBlockReason,
  type PlayLimits,
} from "../lib/limits.js";
import {
  hintStyle,
  innerCardStyle,
  inputStyle,
  labelStyle,
  palette,
  sectionLabelStyle,
  subtitleStyle,
  titleStyle,
} from "../theme.js";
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
  const blockedReason = topUpBlockReason(limits);
  const blocked = limits.locked || isCapReached(limits);
  const [dollars, setDollars] = useState("25");
  const [cashBalanceCents, setCashBalanceCents] = useState<number | null>(null);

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
      onNotice("danger", `Top-up rejected: ${describeError(error)}`);
    },
  });

  const parsedDollars = Number.parseFloat(dollars);
  const amountCents = Number.isFinite(parsedDollars)
    ? Math.round(parsedDollars * 100)
    : 0;
  const validAmount = amountCents >= 100 && amountCents <= 500_000;

  return (
    <section style={innerCardStyle} aria-labelledby="limits-topup-heading">
      <p style={sectionLabelStyle}>Stored value</p>
      <h3 id="limits-topup-heading" style={{ ...titleStyle, fontSize: 18, marginTop: 4 }}>
        Wallet top-up
      </h3>
      <p style={{ ...subtitleStyle, marginTop: 4, fontSize: 13 }}>
        Adds cash to your resort wallet. The server blocks it while your group-wide limit is
        locked or at the cap. Spend today:{" "}
        <strong style={{ color: palette.ink }}>{formatCents(limits.spentTodayCents)}</strong>
        {limits.dailyCapCents === null
          ? " with no cap configured."
          : ` of ${formatCents(limits.dailyCapCents)}.`}
      </p>

      <label
        htmlFor="top-up-amount"
        style={{
          ...labelStyle,
          display: "grid",
          gap: 6,
          marginTop: 12,
          marginBottom: 0,
        }}
      >
        Amount (USD)
        <input
          id="top-up-amount"
          inputMode="decimal"
          value={dollars}
          onChange={(event) => setDollars(event.target.value)}
          disabled={blocked || topUpMutation.isPending}
          style={{
            ...inputStyle,
            minHeight: 48,
            padding: "10px 14px",
            fontSize: 15,
            opacity: blocked ? 0.55 : 1,
          }}
        />
      </label>

      <div style={{ marginTop: 10 }}>
        <Button
          type="button"
          variant="ghost"
          disabled={blocked || !validAmount || topUpMutation.isPending}
          onClick={() => {
            if (blockedReason !== null) {
              onNotice("danger", `Top-up blocked. ${blockedReason}`);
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
        </Button>
      </div>

      <p
        role="status"
        style={{
          margin: "10px 0 0",
          fontSize: 12.5,
          lineHeight: 1.5,
          color: blocked ? palette.red : palette.green,
        }}
      >
        <strong>{blocked ? "Blocked. " : "Allowed. "}</strong>
        {blockedReason ?? "Under the cap and no server lock is set."}
      </p>

      {cashBalanceCents !== null ? (
        <p style={{ ...hintStyle, marginTop: 8, color: palette.ink }}>
          Cash balance: <strong>{formatCents(cashBalanceCents)}</strong>
        </p>
      ) : null}

      <p style={{ ...hintStyle, marginTop: 8 }}>
        One transaction: top-up row, cash balance, `wallet.topup` outbox. Idempotency-Key enforced.
      </p>
    </section>
  );
}
