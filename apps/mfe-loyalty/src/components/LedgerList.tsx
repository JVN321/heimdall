import { useState } from "react";

import {
  Badge,
  CardContent,
  CardHeader,
  CardTitle,
  Icon,
  Separator,
  ShadcnButton,
  ShadcnCard,
  Sheet,
  Skeleton,
} from "@resort/ui";

import type { LedgerEntry } from "../lib/api.js";
import { formatDateTime, formatMoney, formatPoints } from "../lib/format.js";
import { formatMultiplier } from "../lib/tier.js";
import { color, font, space, srOnlyStyle, type } from "../theme.js";

export type LedgerListProps = {
  entries: LedgerEntry[];
  isLoading: boolean;
  errorText: string | null;
};

/** Five rows is the whole history teaser; the rest is one tap away. */
const PREVIEW_ROWS = 5;

function humanize(value: string): string {
  return value.charAt(0) + value.slice(1).toLowerCase();
}

function LedgerRow({ entry, last }: { entry: LedgerEntry; last: boolean }) {
  const credit = entry.entryType === "CREDIT";
  return (
    <li
      style={{
        display: "flex",
        alignItems: "center",
        gap: space.md,
        minHeight: 48,
        padding: "10px 0",
        borderBottom: last ? "none" : "1px solid var(--border)",
      }}
    >
      <Icon
        name={credit ? "check" : "ticket"}
        size={20}
        color={credit ? color.green : color.ink600}
      />
      <div style={{ display: "grid", gap: 2, minWidth: 0, flex: 1 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
          <strong
            style={{
              fontFamily: font.body,
              fontStyle: "normal",
              fontSize: 14,
              fontWeight: 650,
              color: color.ink900,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {humanize(entry.source)}
          </strong>
          {entry.multiplierBps > 10_000 ? (
            <Badge variant="yellow" className="hd-tabular" style={{ fontSize: 10, padding: "2px 7px" }}>
              {formatMultiplier(entry.multiplierBps)}
            </Badge>
          ) : null}
        </div>
        <p style={{ ...type.meta, fontSize: 11.5 }}>
          {formatDateTime(entry.createdAt)}
          {entry.moneyCents != null ? ` · ${formatMoney(entry.moneyCents)}` : ""}
        </p>
      </div>
      <span
        className="hd-tabular"
        style={{
          fontFamily: font.body,
          fontSize: 14,
          fontWeight: 700,
          whiteSpace: "nowrap",
          color: credit ? color.green : color.ink900,
        }}
      >
        {credit ? "+" : "−"}
        {formatPoints(entry.points)} pts
      </span>
    </li>
  );
}

function LedgerRows({ entries }: { entries: LedgerEntry[] }) {
  return (
    <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
      {entries.map((entry, index) => (
        <LedgerRow key={entry.id} entry={entry} last={index === entries.length - 1} />
      ))}
    </ul>
  );
}

/** Five placeholder rows shaped like a real ledger entry: icon, source, meta, amount. */
function LedgerRowsSkeleton() {
  return (
    <div aria-hidden="true" style={{ display: "grid", gap: 0 }}>
      {[0, 1, 2, 3, 4].map((index) => (
        <div
          key={index}
          style={{
            display: "flex",
            alignItems: "center",
            gap: space.md,
            minHeight: 48,
            padding: "10px 0",
            borderBottom: index === 4 ? "none" : `1px solid ${color.lineSoft}`,
          }}
        >
          <Skeleton width={20} height={20} radius={999} />
          <div style={{ display: "grid", gap: 6, flex: 1, minWidth: 0 }}>
            <Skeleton width={`${48 + index * 7}%`} height={10} />
            <Skeleton width="34%" height={8} />
          </div>
          <Skeleton width={62} height={12} />
        </div>
      ))}
    </div>
  );
}

function StateLine({ children, tone }: { children: string; tone?: "quiet" | "error" }) {
  return (
    <p
      role={tone === "error" ? "alert" : undefined}
      style={{
        margin: 0,
        display: "flex",
        alignItems: "center",
        gap: space.sm,
        minHeight: 48,
        fontFamily: font.body,
        fontSize: 13,
        color: tone === "error" ? color.red : color.ink600,
      }}
    >
      <Icon name="clock" size={18} color={tone === "error" ? color.red : color.ink400} />
      <span>{children}</span>
    </p>
  );
}

/**
 * Ledger teaser: the last five rows, then one control that opens the full list
 * in a sheet. The query (limit 10) is unchanged; the sheet renders whatever it
 * returns.
 */
export function LedgerList({ entries, isLoading, errorText }: LedgerListProps) {
  const [open, setOpen] = useState(false);
  const preview = entries.slice(0, PREVIEW_ROWS);

  return (
    <section aria-labelledby="loyalty-ledger-title" style={{ minWidth: 0 }}>
      <ShadcnCard>
        <CardHeader>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: space.sm,
            }}
          >
            <CardTitle id="loyalty-ledger-title">Activity</CardTitle>
            {isLoading ? (
              <Skeleton width={64} height={18} radius={999} />
            ) : (
              <Badge variant="quiet" className="hd-tabular">
                {entries.length > 0 ? `${entries.length} entries` : "No entries"}
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent style={{ display: "grid", gap: space.xs, paddingTop: space.md }}>
          {isLoading ? (
            <div aria-busy="true" role="status">
              <span style={srOnlyStyle}>Loading activity…</span>
              <LedgerRowsSkeleton />
            </div>
          ) : null}
          {errorText ? <StateLine tone="error">{errorText}</StateLine> : null}
          {!isLoading && !errorText && entries.length === 0 ? (
            <StateLine>No activity yet.</StateLine>
          ) : null}

          {preview.length > 0 ? <LedgerRows entries={preview} /> : null}

          {entries.length > 0 ? (
            <>
              <Separator />
              <ShadcnButton
                type="button"
                variant="quiet"
                onClick={() => setOpen(true)}
                aria-haspopup="dialog"
                style={{ width: "100%", justifyContent: "space-between", padding: "0 4px" }}
              >
                <span>View all {entries.length} entries</span>
                <Icon name="chevron" size={18} />
              </ShadcnButton>
            </>
          ) : null}
        </CardContent>
      </ShadcnCard>

      <Sheet open={open} title="Ledger" onClose={() => setOpen(false)}>
        <p style={type.meta}>Most recent {entries.length} entries.</p>
        <LedgerRows entries={entries} />
      </Sheet>
    </section>
  );
}
