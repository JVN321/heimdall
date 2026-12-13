import { useState } from "react";
import type { ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { stepUp } from "@resort/domain";
import { Badge, Icon, ShadcnButton, Sheet, Skeleton, SkeletonText } from "@resort/ui";

import { BalancesCard } from "./components/BalancesCard.js";
import { ForecastCard } from "./components/ForecastCard.js";
import { LimitsForm } from "./components/LimitsForm.js";
import { LockBanner, StatusNotice, type NoticeTone } from "./components/LockBanner.js";
import { SessionTimer } from "./components/SessionTimer.js";
import { meterStatus, SpendMeter } from "./components/SpendMeter.js";
import { SpendSimulator } from "./components/SpendSimulator.js";
import { LimitsStyles } from "./components/Styles.js";
import { TopUpPanel } from "./components/TopUpPanel.js";
import { balancesQueryKey, fetchBalances } from "./lib/balances.js";
import { fetchPlayForecast, forecastQueryKey } from "./lib/forecast.js";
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
import { refreshAfterSpend, spendErrorText } from "./lib/spend.js";
import { eyebrowStyle, palette, srOnlyStyle, subtitleStyle, titleStyle } from "./theme.js";

/** Props follow the shared T3/T4/T5 scope contract; every field is optional. */
export type LimitsWidgetProps = ShellScope;

type Notice = { tone: NoticeTone; text: string };

function isUnauthorized(error: unknown): boolean {
  return error instanceof GraphQLRequestError && error.code === "unauthorized";
}

/**
 * The remote is a plain section on the shell page: no enclosing surface or
 * elevation around it. Child sections carry their own hairline dividers.
 */
function Frame({ children }: { children: ReactNode }) {
  return (
    <section
      className="resort-limits-shell"
      aria-labelledby="limits-heading"
      style={{ display: "grid", gap: 20, minWidth: 0 }}
    >
      <LimitsStyles />
      {children}
    </section>
  );
}

function Eyebrow() {
  return <p style={eyebrowStyle}>Group-wide cap</p>;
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
  const forecastKey = forecastQueryKey(accountId);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetNotice, setSheetNotice] = useState<Notice | null>(null);
  const [stepUpPending, setStepUpPending] = useState(false);

  const limitsQuery = useQuery({
    queryKey,
    queryFn: ({ signal }) => fetchLimits(signal),
    staleTime: 15_000,
    retry: 1,
  });

  /**
   * The forecast reuses today's cap and rate, so it is only worth asking for
   * once the limits read proved the session is signed in. A failure stays
   * inside the card; it never gates the cap, balances or simulator.
   */
  const forecastQuery = useQuery({
    queryKey: forecastKey,
    queryFn: ({ signal }) => fetchPlayForecast(signal),
    enabled: limitsQuery.isSuccess,
    staleTime: 15_000,
    retry: 1,
  });

  // Same wallet row the limits read protects, so the balances never lag the cap.
  const balancesQuery = useQuery({
    queryKey: balancesQueryKey,
    queryFn: ({ signal }) => fetchBalances(signal),
    staleTime: 15_000,
    retry: 1,
  });

  const saveMutation = useMutation({
    mutationFn: (input: LimitsInput) => saveLimits(input, createIdempotencyKey()),
    onSuccess: (next) => {
      queryClient.setQueryData(queryKey, next);
      // A new cap moves the projection window, and the forecast is not part of
      // the limits payload this handler just wrote.
      void queryClient.invalidateQueries({ queryKey: forecastKey });
      setNotice({ tone: "success", text: "Limits saved. Applied group-wide." });
      setSheetNotice(null);
      setSheetOpen(false);
    },
    onError: (error) => {
      const text = `Could not save limits. ${describeError(error)}`;
      setNotice({ tone: "danger", text });
      setSheetNotice({ tone: "danger", text });
    },
  });

  const spendMutation = useMutation({
    mutationFn: (amountCents: number) => simulateSpend(amountCents, createIdempotencyKey()),
    onSuccess: (next, amountCents) => {
      const previous = queryClient.getQueryData<PlayLimits>(queryKey);
      queryClient.setQueryData(queryKey, next);
      // The cash debit and the cap write share one server transaction, so both
      // reads moved; refetch instead of patching the balances locally.
      void refreshAfterSpend(queryClient, queryKey);
      // The debit also changes the play rate, which only the forecast reads.
      void queryClient.invalidateQueries({ queryKey: forecastKey });
      if (next.locked && previous?.locked !== true) {
        setNotice({
          tone: "danger",
          text: `${formatCents(amountCents)} recorded. Top-ups are locked.`,
        });
        return;
      }
      setNotice({
        tone: "success",
        text: `${formatCents(amountCents)} recorded. ${formatCents(next.spentTodayCents)} spent today.`,
      });
    },
    onError: (error) => {
      setNotice({ tone: "danger", text: spendErrorText(error) });
    },
  });

  const closeSheet = () => {
    setSheetOpen(false);
    setSheetNotice(null);
  };

  if (limitsQuery.isPending) {
    return (
      <Frame>
        <div aria-busy="true" style={{ display: "grid", gap: 16, minWidth: 0 }}>
          <span role="status" style={srOnlyStyle}>
            Loading limits…
          </span>

          <header style={{ display: "grid", gap: 6 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
              }}
            >
              <Skeleton width={92} height={10} />
              <Skeleton width={86} height={22} radius={999} />
            </div>
            <Skeleton width="62%" height={26} radius={8} />
            <Skeleton width="44%" height={10} />
          </header>

          <div style={{ borderTop: `1px solid ${palette.lineSoft}`, paddingTop: 20 }}>
            <Skeleton height={96} radius={8} />
          </div>

          <div
            aria-hidden="true"
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))",
              gap: 12,
              borderTop: `1px solid ${palette.lineSoft}`,
              paddingTop: 20,
            }}
          >
            <SkeletonText lines={3} />
            <SkeletonText lines={2} />
          </div>

          <Skeleton height={44} radius={8} />
          <div style={{ borderTop: `1px solid ${palette.lineSoft}`, paddingTop: 20 }}>
            <SkeletonText lines={2} />
          </div>
          <div style={{ borderTop: `1px solid ${palette.lineSoft}`, paddingTop: 20 }}>
            <SkeletonText lines={3} />
          </div>
        </div>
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
          <ShadcnButton
            type="button"
            variant="primary"
            disabled={limitsQuery.isFetching}
            onClick={() => {
              void limitsQuery.refetch();
            }}
          >
            {limitsQuery.isFetching ? "Checking…" : "Check again"}
          </ShadcnButton>
        </div>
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
          <ShadcnButton
            type="button"
            variant="secondary"
            disabled={limitsQuery.isFetching}
            onClick={() => {
              void limitsQuery.refetch();
            }}
          >
            {limitsQuery.isFetching ? "Retrying…" : "Try again"}
          </ShadcnButton>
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
        : `${formatCents(remaining ?? 0)} left today`;

  const subtitle = limits.locked
    ? "Support must reset the account lock."
    : capReached
      ? "Top-ups resume tomorrow."
      : limits.dailyCapCents === null
        ? "Spending is recorded with no cap."
        : percent >= 80
          ? "Close to your cap."
          : "One cap, every property.";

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
          <Badge variant={status.badge}>{status.word}</Badge>
        </div>
        <h2 id="limits-heading" style={titleStyle}>
          {headline}
        </h2>
        <p style={subtitleStyle}>{subtitle}</p>
      </header>

      {notice ? <StatusNotice tone={notice.tone}>{notice.text}</StatusNotice> : null}

      <BalancesCard
        balances={balancesQuery.data}
        isLoading={balancesQuery.isPending}
        errorText={
          balancesQuery.isError
            ? isUnauthorized(balancesQuery.error)
              ? "Sign in to see your balances."
              : "Balances unavailable right now."
            : null
        }
      />

      {blockedReason !== null ? <LockBanner limits={limits} /> : null}

      <ForecastCard
        forecast={forecastQuery.data}
        isLoading={forecastQuery.isPending}
        locked={limits.locked}
        errorText={
          forecastQuery.isError
            ? isUnauthorized(forecastQuery.error)
              ? "Sign in to see your pace forecast."
              : "Pace forecast unavailable right now."
            : null
        }
      />

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))",
          gap: 12,
        }}
      >
        <SpendMeter limits={limits} />
        <SessionTimer limitMinutes={limits.sessionLimitMinutes} />
      </div>

      <ShadcnButton
        type="button"
        variant="primary"
        size="lg"
        onClick={() => {
          setSheetNotice(null);
          setSheetOpen(true);
        }}
        style={{ width: "100%" }}
      >
        <Icon name="sliders" size={18} />
        Adjust limit
      </ShadcnButton>

      <div style={{ borderTop: `1px solid ${palette.lineSoft}`, paddingTop: 16 }}>
        <details>
          <summary
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              minHeight: 44,
              color: palette.ink,
              fontSize: 14,
              fontWeight: 700,
            }}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <Icon name="coins" size={18} color={palette.orange} />
              Spend simulator
              {blockedReason !== null ? (
                <Badge variant="red">{limits.locked ? "Locked" : "Cap reached"}</Badge>
              ) : null}
            </span>
            <span className="resort-limits-chevron" aria-hidden="true">
              <Icon name="chevron" size={18} />
            </span>
          </summary>
          <div style={{ display: "grid", gap: 12, paddingTop: 8 }}>
            <SpendSimulator
              cashBalanceCents={balancesQuery.data?.cashBalanceCents ?? null}
              pendingAmount={spendMutation.isPending ? (spendMutation.variables ?? null) : null}
              onSpend={(amountCents) => {
                setNotice(null);
                spendMutation.mutate(amountCents);
              }}
            />
          </div>
        </details>
      </div>

      <TopUpPanel
        limits={limits}
        onNotice={(tone, text) => {
          setNotice({ tone, text });
        }}
      />

      <Sheet open={sheetOpen} title="Adjust limit" onClose={closeSheet}>
        {sheetNotice ? (
          <StatusNotice tone={sheetNotice.tone}>{sheetNotice.text}</StatusNotice>
        ) : null}
        <LimitsForm
          limits={limits}
          saving={saveMutation.isPending || stepUpPending}
          onCancel={closeSheet}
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
                        ? "Device check cancelled. Limits unchanged."
                        : "Device check failed. Limits unchanged.",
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
    </Frame>
  );
}
