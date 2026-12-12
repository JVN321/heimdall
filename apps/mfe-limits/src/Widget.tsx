import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isStepUpAvailable, stepUp } from "@resort/domain";
import { border, Button, Icon, Pill, ProgressBar, radius, Sheet } from "@resort/ui";

import { LimitsForm } from "./components/LimitsForm.js";
import { LockBanner, StatusNotice, type NoticeTone } from "./components/LockBanner.js";
import { SessionTimer } from "./components/SessionTimer.js";
import { meterStatus, SpendMeter } from "./components/SpendMeter.js";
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
  goldHairline,
  hintStyle,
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
  return <p style={eyebrowStyle}>Play limits · group-wide</p>;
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
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetNotice, setSheetNotice] = useState<Notice | null>(null);
  const [stepUpPending, setStepUpPending] = useState(false);
  const [stepUpAvailable, setStepUpAvailable] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    void isStepUpAvailable().then((available) => {
      if (!cancelled) setStepUpAvailable(available);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  const [infoOpen, setInfoOpen] = useState(false);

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
      setSheetOpen(false);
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
        <header style={{ display: "grid", gap: 6 }}>
          <Eyebrow />
          <h2 id="limits-heading" style={titleStyle}>
            Loading your limits…
          </h2>
          <p style={subtitleStyle}>Reading the group-wide cap from the server.</p>
        </header>
        <ProgressBar value={0.45} tone="blue" height={10} label="Loading limits" valueText="…" />
      </Frame>
    );
  }

  if (limitsQuery.isError && isUnauthorized(limitsQuery.error)) {
    return (
      <Frame>
        <header style={{ display: "grid", gap: 6 }}>
          <Eyebrow />
          <h2 id="limits-heading" style={titleStyle}>
            Sign in to see your limits
          </h2>
          <p style={subtitleStyle}>Limits live on your member account.</p>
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
        <p style={hintStyle}>One cap, group-wide; no property filter is sent.</p>
      </Frame>
    );
  }

  if (limitsQuery.isError || !limitsQuery.data) {
    return (
      <Frame>
        <header style={{ display: "grid", gap: 6 }}>
          <Eyebrow />
          <h2 id="limits-heading" style={titleStyle}>
            Limits unavailable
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
  const percent = spendPercent(limits);
  const status = meterStatus(limits, percent);
  const remaining =
    limits.dailyCapCents === null
      ? null
      : Math.max(0, limits.dailyCapCents - limits.spentTodayCents);

  const headline = limits.locked
    ? "Top-ups are locked"
    : capReached
      ? "Daily cap reached"
      : limits.dailyCapCents === null
        ? "No cap set"
        : `${formatCents(remaining ?? 0)} of ${formatCents(limits.dailyCapCents)} left today`;

  const subtitle = limits.locked
    ? "The server lock stays until support resets it."
    : capReached
      ? "Spending is recorded; top-ups are blocked."
      : limits.dailyCapCents === null
        ? "Spending is recorded; no cap is set."
        : percent >= 80
          ? "Close to your cap. Lower it any time."
          : "One cap, enforced at every property.";

  return (
    <Frame>
      <header style={{ display: "grid", gap: 6 }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
            flexWrap: "wrap",
          }}
        >
          <Eyebrow />
          <Pill tone={status.tone}>{status.word}</Pill>
        </div>
        <h2 id="limits-heading" style={titleStyle}>
          {headline}
        </h2>
        <p style={subtitleStyle}>{subtitle}</p>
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
        <SessionTimer limitMinutes={limits.sessionLimitMinutes} />
      </div>

      <Button
        type="button"
        variant="primary"
        onClick={() => {
          setInfoOpen(false);
          setSheetOpen(true);
        }}
        style={{ width: "100%", minHeight: 52 }}
      >
        <Icon name="sliders" size={18} />
        Adjust limit
      </Button>

      <details
        style={{
          border: border.glass,
          borderRadius: radius.soft,
          background: "rgba(255, 255, 255, 0.035)",
          overflow: "hidden",
        }}
      >
        <summary
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
            minHeight: 48,
            padding: "0 14px",
            color: palette.ink,
            fontSize: 13,
            fontWeight: 700,
            listStyle: "none",
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <Icon name="sliders" size={18} />
            Judge demo tools
            {blockedReason !== null ? (
              <Pill tone="red">{limits.locked ? "Locked" : "Cap reached"}</Pill>
            ) : null}
          </span>
          <span
            className="resort-limits-chevron"
            aria-hidden="true"
            style={{ display: "inline-flex" }}
          >
            <Icon name="chevron" size={18} />
          </span>
        </summary>
        <div
          style={{
            display: "grid",
            gap: 12,
            padding: 12,
            borderTop: goldHairline,
          }}
        >
          <SpendSimulator
            pendingAmount={spendMutation.isPending ? (spendMutation.variables ?? null) : null}
            onSpend={(amountCents) => {
              setNotice(null);
              spendMutation.mutate(amountCents);
            }}
          />
        </div>
      </details>

      <TopUpPanel
        limits={limits}
        onNotice={(tone, text) => {
          setNotice({ tone, text });
        }}
      />

      <footer
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          flexWrap: "wrap",
        }}
      >
        <p style={{ ...hintStyle, flex: "1 1 200px" }}>
          Server state only. The lock is written inside the spend transaction.
        </p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            setSheetOpen(false);
            setInfoOpen(true);
          }}
          style={{ minHeight: 48 }}
        >
          How limits work
          <Icon name="arrow" size={16} />
        </Button>
      </footer>

      <Sheet
        open={sheetOpen}
        title="Adjust limit"
        onClose={() => {
          setSheetOpen(false);
          setSheetNotice(null);
        }}
      >
        {sheetNotice ? (
          <StatusNotice tone={sheetNotice.tone}>{sheetNotice.text}</StatusNotice>
        ) : stepUpAvailable === false ? (
          <StatusNotice tone="info">
            Device check is not available in this browser — changes are saved without a prompt.
          </StatusNotice>
        ) : null}
        {saveMutation.isError && notice && !sheetNotice ? (
          <StatusNotice tone={notice.tone}>{notice.text}</StatusNotice>
        ) : null}
        <LimitsForm
          limits={limits}
          saving={saveMutation.isPending || stepUpPending}
          onCancel={() => {
            setSheetOpen(false);
            setSheetNotice(null);
          }}
          onSave={(input) => {
            setNotice(null);
            setSheetNotice(null);
            void (async () => {
              setStepUpPending(true);
              try {
                const proof = await stepUp("Confirm your play limits");
                if (!proof.ok && proof.method !== "unsupported") {
                  setSheetNotice({
                    tone: "danger",
                    text:
                      proof.method === "cancelled"
                        ? "Device check cancelled — the limits were not changed."
                        : `Device check failed: ${proof.reason ?? proof.method}. The limits were not changed.`,
                  });
                  return;
                }
                saveMutation.mutate(input);
              } finally {
                setStepUpPending(false);
              }
            })();
          }}
        />
      </Sheet>

      <Sheet
        open={infoOpen}
        title="How limits are enforced"
        onClose={() => setInfoOpen(false)}
        footer={
          <Button
            type="button"
            variant="ghost"
            disabled={limitsQuery.isFetching}
            onClick={() => {
              void limitsQuery.refetch();
            }}
            style={{ width: "100%" }}
          >
            {limitsQuery.isFetching ? "Refreshing…" : "Refresh from server"}
          </Button>
        }
      >
        <p style={{ ...subtitleStyle, color: palette.ink }}>
          The server stores one cap and today's spend for your account. Every property reads the
          same record; the property switcher is ignored here.
        </p>
        <p style={{ ...subtitleStyle, color: palette.ink }}>
          The lock is written inside the spend transaction, so the lock and the numbers you see
          cannot drift apart.
        </p>
        <p style={{ ...subtitleStyle, color: palette.ink }}>
          Saving a limit and recording spend both send an Idempotency-Key, so a retried request
          cannot apply twice.
        </p>
      </Sheet>
    </Frame>
  );
}
