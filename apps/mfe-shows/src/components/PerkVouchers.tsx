import { useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import {
  Alert,
  AlertDescription,
  Badge,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  ShadcnButton,
  SkeletonCard,
  color,
  font,
} from "@resort/ui";
import type { BadgeProps } from "@resort/ui";

import { formatDateTime, formatPoints } from "../lib/format.js";
import { describeError, isUnauthorizedError } from "../lib/graphql.js";
import {
  fetchPerkVouchers,
  perkVoucherQueryKey,
  perkVoucherState,
  perkVoucherView,
  type PerkVoucher,
  type PerkVoucherState,
} from "../lib/perkVouchers.js";
import {
  eyebrowStyle,
  mutedTextStyle,
  panelSurface,
  sectionHeadingStyle,
  srOnlyStyle,
} from "../lib/theme.js";
import { PassDetails } from "./PassDetails.js";

type PerkVouchersProps = {
  /** The widget's authenticated flag: a signed-out guest never fires the query. */
  enabled: boolean;
};

const STATUS_META: Record<PerkVoucherState, { label: string; tone: BadgeProps["variant"] }> = {
  valid: { label: "Valid", tone: "success" },
  used: { label: "Used", tone: "quiet" },
  expired: { label: "Expired", tone: "destructive" },
};

/** One line under the row: when it dies, or when staff took it. */
function expiryLine(voucher: PerkVoucher): string {
  switch (perkVoucherState(voucher)) {
    case "used":
      return voucher.redeemedAt
        ? `Used ${formatDateTime(voucher.redeemedAt)}`
        : "Used at the venue";
    case "expired":
      return `Expired ${formatDateTime(voucher.expiresAt)}`;
    case "valid":
      return `Expires ${formatDateTime(voucher.expiresAt)}`;
  }
}

/**
 * Perk vouchers bought with points. The list stays token-free — the signed
 * `hp1:` payload and its QR exist only inside the centered pass dialog, the
 * same one the reservation passes use.
 */
export function PerkVouchers({ enabled }: PerkVouchersProps) {
  const [viewingId, setViewingId] = useState<string | null>(null);
  const dialogTitleId = useId();
  const dialogDescriptionId = useId();

  const query = useQuery({
    queryKey: perkVoucherQueryKey,
    queryFn: ({ signal }) => fetchPerkVouchers(signal),
    enabled,
    // A 401 is final; only a transport hiccup is worth one retry.
    retry: (failureCount, error) => failureCount < 1 && !isUnauthorizedError(error),
    staleTime: 15_000,
  });

  // No shelf for a guest the server does not know: a 401 hides the section
  // instead of leaving an empty card behind on the Passes tab.
  if (!enabled || isUnauthorizedError(query.error)) return null;

  const vouchers = query.data ?? [];
  const selected =
    viewingId == null ? null : (vouchers.find((item) => item.id === viewingId) ?? null);

  return (
    <section aria-labelledby="perk-vouchers" style={{ ...panelSurface, minWidth: 0 }}>
      <div
        style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "start" }}
      >
        <div style={{ minWidth: 0 }}>
          <p style={eyebrowStyle}>Wallet</p>
          <h2 id="perk-vouchers" style={sectionHeadingStyle}>
            Perk vouchers
          </h2>
        </div>
        {vouchers.length > 0 ? (
          <Badge variant="secondary" style={{ flexShrink: 0 }}>
            {vouchers.length} issued
          </Badge>
        ) : null}
      </div>

      <p style={{ ...mutedTextStyle, marginTop: 4 }}>
        One-time credits bought with points. Staff validate them at the venue.
      </p>

      {query.isPending ? (
        <div aria-busy="true" style={{ marginTop: 12, display: "grid", gap: 8 }}>
          <span role="status" style={srOnlyStyle}>
            Loading perk vouchers…
          </span>
          {[0, 1].map((index) => (
            <SkeletonCard key={index} lines={2} titleHeight={14} />
          ))}
        </div>
      ) : query.isError ? (
        <Alert style={{ marginTop: 12 }}>
          <div className="hd-ui-alert-body" style={{ flex: 1 }}>
            <AlertDescription>{describeError(query.error)}</AlertDescription>
          </div>
          <ShadcnButton
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void query.refetch()}
            disabled={query.isFetching}
          >
            {query.isFetching ? "Retrying…" : "Retry"}
          </ShadcnButton>
        </Alert>
      ) : vouchers.length === 0 ? (
        <p style={{ ...mutedTextStyle, marginTop: 12, color: color.ink400 }}>
          No perk vouchers yet. Redeem a perk in Wallet.
        </p>
      ) : (
        <ul
          style={{
            listStyle: "none",
            margin: "8px 0 0",
            padding: 0,
            minWidth: 0,
          }}
        >
          {vouchers.map((voucher) => {
            const state = STATUS_META[perkVoucherState(voucher)];
            return (
              <li
                key={voucher.id}
                style={{
                  listStyle: "none",
                  display: "grid",
                  gap: 6,
                  alignContent: "start",
                  padding: "12px 0",
                  borderBottom: `1px solid ${color.lineSoft}`,
                  minWidth: 0,
                }}
              >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "start",
                      justifyContent: "space-between",
                      gap: 8,
                      minWidth: 0,
                    }}
                  >
                    <span
                      style={{
                        minWidth: 0,
                        fontFamily: font.display,
                        fontSize: 15.5,
                        fontWeight: 600,
                        lineHeight: 1.25,
                        color: color.ink900,
                        overflowWrap: "anywhere",
                      }}
                    >
                      {voucher.perkName}
                    </span>
                    <Badge variant={state.tone} style={{ flexShrink: 0 }}>
                      {state.label}
                    </Badge>
                  </div>

                  {voucher.description ? (
                    <span
                      style={{
                        fontSize: 12,
                        lineHeight: 1.4,
                        color: color.ink600,
                        overflowWrap: "anywhere",
                      }}
                    >
                      {voucher.description}
                    </span>
                  ) : null}

                  <span
                    className="hd-tabular"
                    style={{
                      fontSize: 11.5,
                      lineHeight: 1.4,
                      color: color.ink600,
                      overflowWrap: "anywhere",
                    }}
                  >
                    {formatPoints(voucher.pointCost)} pts ·{" "}
                    {voucher.propertyName ?? "Any resort property"}
                  </span>

                  <span
                    style={{
                      fontSize: 11,
                      lineHeight: 1.4,
                      color: state.tone === "destructive" ? color.red : color.ink400,
                    }}
                  >
                    {expiryLine(voucher)}
                  </span>

                  <div
                    style={{
                      display: "flex",
                      justifyContent: "flex-end",
                      gap: 8,
                      paddingTop: 2,
                    }}
                  >
                    <ShadcnButton
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setViewingId(voucher.id)}
                      style={{ minHeight: 44 }}
                    >
                      View pass
                    </ShadcnButton>
                  </div>
              </li>
            );
          })}
        </ul>
      )}

      <Dialog
        open={selected != null}
        onOpenChange={(next) => {
          if (!next) setViewingId(null);
        }}
      >
        {selected ? (
          <DialogContent
            aria-labelledby={dialogTitleId}
            aria-describedby={dialogDescriptionId}
            style={{ maxWidth: 420 }}
          >
            <DialogHeader>
              <DialogTitle id={dialogTitleId}>{selected.perkName}</DialogTitle>
              <DialogDescription id={dialogDescriptionId}>
                <span className="hd-tabular">{formatPoints(selected.pointCost)} pts</span> ·{" "}
                {selected.propertyName ?? "Any resort property"}
              </DialogDescription>
            </DialogHeader>

            <PassDetails key={selected.token} kind="perk" view={perkVoucherView(selected)} />

            <DialogFooter>
              <ShadcnButton
                type="button"
                variant="ghost"
                onClick={() => setViewingId(null)}
                style={{ width: "100%", minHeight: 44 }}
              >
                Close
              </ShadcnButton>
            </DialogFooter>
          </DialogContent>
        ) : null}
      </Dialog>
    </section>
  );
}
