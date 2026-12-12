import { useState } from "react";
import type { ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@resort/ui";

import { LimitsForm } from "./components/LimitsForm.js";
import { LockBanner, StatusNotice, type NoticeTone } from "./components/LockBanner.js";
import { SessionTimer } from "./components/SessionTimer.js";
import { SpendMeter } from "./components/SpendMeter.js";
import { SpendSimulator } from "./components/SpendSimulator.js";
import { LimitsStyles } from "./components/Styles.js";
import { TopUpPanel } from "./components/TopUpPanel.js";
import { formatCents } from "./lib/format.js";
import { createIdempotencyKey, describeError, GraphQLRequestError } from "./lib/graphql.js";
import {
  fetchLimits,
  isCapReached,
  limitsQueryKey,
  saveLimits,
  simulateSpend,
  spendPercent,
  topUpBlockReason,
  type LimitsInput,
  type PlayLimits,
} from "./lib/limits.js";
import type { ShellScope } from "./lib/scope.js";
import {
  cardStyle,
  eyebrowStyle,
  hintStyle,
  innerCardStyle,
  palette,
  subtitleStyle,
  titleStyle,
} from "./theme.js";

/** Props follow the shared T3/T4/T5 scope contract; every field is optional. */
export type LimitsWidgetProps = ShellScope;

type Notice = { tone: NoticeTone; text: string };

function isUnauthorized(error: unknown): boolean {
  return error instanceof GraphQLRequestError && error.code === "unauthorized";
}

function Frame({ children }: { children: ReactNode }) {
  return (
    <section
      className="resort-limits-shell"
      aria-labelledby="limits-heading"
      style={{ ...cardStyle, display: "grid", gap: 16 }}
    >
      <LimitsStyles />
      {children}
    </section>
  );
}

function Eyebrow() {
  return <p style={eyebrowStyle}>PLAY LIMITS · GROUP-WIDE</p>;
}

/**
 * Play limits are stored once per account and enforced by the server. The
 * widget accepts the shell scope because the host passes it, but it must never
 * forward `propertyId`: a property-scoped limit would defeat the group-wide
 * lock in ARCHITECTURE §5.1.
 */
export function LimitsWidget(props: ShellScope) {
  const { accountId } = props;
  const queryClient = useQueryClient();
  const queryKey = limitsQueryKey(accountId);
  const [notice, setNotice] = useState<Notice | null>(null);

  const limitsQuery = useQuery({
    queryKey,
    queryFn: ({ signal }) => fetchLimits(signal),
    staleTime: 15_000,
    retry: 1,
  });

  const saveMutation = useMutation({
    mutationFn: (input: LimitsInput) => saveLimits(input, createIdempotencyKey()),
    onSuccess: (next) => {
      queryClient.setQueryData(queryKey, next);
      setNotice({
        tone: "success",
        text: "Limits saved to the server. They apply group-wide at every property.",
      });
    },
    onError: (error) => {
      setNotice({
        tone: "danger",
        text: `The server rejected this limit change: ${describeError(error)}`,
      });
    },
  });

  const spendMutation = useMutation({
    mutationFn: (amountCents: number) => simulateSpend(amountCents, createIdempotencyKey()),
    onSuccess: (next, amountCents) => {
      const previous = queryClient.getQueryData<PlayLimits>(queryKey);
      queryClient.setQueryData(queryKey, next);
      if (next.locked && previous?.locked !== true) {
        setNotice({
          tone: "danger",
          text: `The server locked top-ups after ${formatCents(amountCents)} of simulated spend: spentTodayCents is now ${formatCents(next.spentTodayCents)} against a ${next.dailyCapCents === null ? "cleared" : formatCents(next.dailyCapCents)} cap.`,
        });
        return;
      }
      setNotice({
        tone: "success",
        text: `Simulated ${formatCents(amountCents)} of spend. The meter now shows ${formatCents(next.spentTodayCents)}${next.dailyCapCents === null ? " with no cap" : ` of ${formatCents(next.dailyCapCents)}`}.`,
      });
    },
    onError: (error) => {
      setNotice({
        tone: "danger",
        text: `The server rejected the simulated spend: ${describeError(error)}`,
      });
    },
  });

  if (limitsQuery.isPending) {
    return (
      <Frame>
        <header>
          <Eyebrow />
          <h2 id="limits-heading" style={titleStyle}>
            Loading your limits…
          </h2>
          <p style={subtitleStyle}>Fetching the group-wide cap and lock state from the server.</p>
        </header>
        <div
          aria-hidden="true"
          style={{ height: 10, borderRadius: 999, background: "#222", overflow: "hidden" }}
        >
          <div style={{ width: "38%", height: "100%", background: palette.gold, opacity: 0.5 }} />
        </div>
      </Frame>
    );
  }

  if (limitsQuery.isError && isUnauthorized(limitsQuery.error)) {
    return (
      <Frame>
        <header>
          <Eyebrow />
          <h2 id="limits-heading" style={titleStyle}>
            Sign in to manage play limits
          </h2>
          <p style={subtitleStyle}>
            Play limits live on your member account, not in the browser. Sign in through the resort
            shell and this card will load your group-wide cap, spend and lock state automatically.
          </p>
        </header>
        <div>
          <Button
            type="button"
            variant="primary"
            disabled={limitsQuery.isFetching}
            onClick={() => {
              void limitsQuery.refetch();
            }}
          >
            {limitsQuery.isFetching ? "Checking…" : "Check again"}
          </Button>
        </div>
        <p style={hintStyle}>
          Nothing is cached locally and no property filter is sent: one cap covers every property in
          the group.
        </p>
      </Frame>
    );
  }

  if (limitsQuery.isError || !limitsQuery.data) {
    return (
      <Frame>
        <header>
          <Eyebrow />
          <h2 id="limits-heading" style={titleStyle}>
            Play limits unavailable
          </h2>
          <p style={subtitleStyle}>
            {limitsQuery.isError
              ? describeError(limitsQuery.error)
              : "The server returned no limits payload."}
          </p>
        </header>
        <div>
          <Button
            type="button"
            variant="ghost"
            disabled={limitsQuery.isFetching}
            onClick={() => {
              void limitsQuery.refetch();
            }}
            style={{ borderColor: palette.borderStrong }}
          >
            {limitsQuery.isFetching ? "Retrying…" : "Retry"}
          </Button>
        </div>
      </Frame>
    );
  }

  const limits: PlayLimits = limitsQuery.data;
  const capReached = isCapReached(limits);
  const blockedReason = topUpBlockReason(limits);
  const headline = limits.locked
    ? "Top-ups are locked"
    : capReached
      ? "Daily cap reached"
      : "Your play limits are active";
  const statusLabel = limits.locked ? "LOCKED" : capReached ? "CAP REACHED" : "ACTIVE";
  const statusColor =
    limits.locked || capReached
      ? palette.danger
      : spendPercent(limits) >= 80
        ? palette.amber
        : palette.green;

  return (
    <Frame>
      <header style={{ display: "grid", gap: 4 }}>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: 10,
          }}
        >
          <div>
            <Eyebrow />
            <h2 id="limits-heading" style={titleStyle}>
              {headline}
            </h2>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span
              style={{
                border: `1px solid ${statusColor}88`,
                borderRadius: 999,
                padding: "3px 9px",
                fontSize: 10,
                fontWeight: 700,
                letterSpacing: 1.1,
                color: statusColor,
                background: `${statusColor}14`,
                whiteSpace: "nowrap",
              }}
            >
              {statusLabel}
            </span>
            <Button
              type="button"
              variant="ghost"
              disabled={limitsQuery.isFetching}
              onClick={() => {
                void limitsQuery.refetch();
              }}
              style={{
                padding: "5px 10px",
                fontSize: 11,
                borderColor: palette.borderStrong,
                color: palette.muted,
              }}
            >
              {limitsQuery.isFetching ? "Refreshing…" : "Refresh"}
            </Button>
          </div>
        </div>
        <p style={subtitleStyle}>
          One member, one cap. These limits apply at every property in the group — the shell's
          property switcher is deliberately ignored here.
        </p>
      </header>

      {notice ? <StatusNotice tone={notice.tone}>{notice.text}</StatusNotice> : null}

      {blockedReason !== null ? <LockBanner limits={limits} blockedReason={blockedReason} /> : null}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 250px), 1fr))",
          gap: 12,
        }}
      >
        <SpendMeter limits={limits} />
        {limits.sessionLimitMinutes === null ? (
          <section style={innerCardStyle} aria-labelledby="limits-no-timer">
            <p
              style={{
                margin: 0,
                fontSize: 11,
                fontWeight: 600,
                letterSpacing: 1.2,
                textTransform: "uppercase",
                color: palette.faint,
              }}
            >
              Session timer
            </p>
            <h3 id="limits-no-timer" style={{ ...titleStyle, fontSize: 18 }}>
              No session reminder
            </h3>
            <p style={{ ...subtitleStyle, fontSize: 12.5 }}>
              Set whole minutes in the form below to start a local timer from the moment this card
              loads. Blank keeps it off.
            </p>
          </section>
        ) : (
          <SessionTimer limitMinutes={limits.sessionLimitMinutes} />
        )}
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))",
          gap: 12,
          alignItems: "start",
        }}
      >
        <LimitsForm
          limits={limits}
          saving={saveMutation.isPending}
          onSave={(input) => {
            setNotice(null);
            saveMutation.mutate(input);
          }}
        />
        <div style={{ display: "grid", gap: 12 }}>
          <SpendSimulator
            pendingAmount={spendMutation.isPending ? (spendMutation.variables ?? null) : null}
            onSpend={(amountCents) => {
              setNotice(null);
              spendMutation.mutate(amountCents);
            }}
          />
          <TopUpPanel
            limits={limits}
            onNotice={(tone, text) => {
              setNotice({ tone, text });
            }}
          />
        </div>
      </div>

      <footer style={{ display: "grid", gap: 4 }}>
        <p style={hintStyle}>
          Server state read from{" "}
          <code>
            limits {"{"} dailyCapCents spentTodayCents sessionLimitMinutes locked {"}"}
          </code>
          ; the meter is never computed from local counters. The lock is written by{" "}
          <code>recordSpend</code> inside the spend transaction.
        </p>
        <p style={{ ...hintStyle, margin: 0, color: palette.faint }}>
          <code>setLimits</code> and <code>simulateSpend</code> both send an{" "}
          <code>Idempotency-Key</code>. No property filter is ever sent.
        </p>
      </footer>
    </Frame>
  );
}
