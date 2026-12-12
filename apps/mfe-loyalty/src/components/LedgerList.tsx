import { useState } from "react";

import { Card, Icon, Pill, Sheet } from "@resort/ui";

import type { LedgerEntry } from "../lib/api.js";
import { formatDateTime, formatMoney, formatPoints } from "../lib/format.js";
import { formatMultiplier } from "../lib/tier.js";
import { border, color, font, space, type } from "../theme.js";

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
        borderBottom: last ? "none" : border.hairline,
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
              fontSize: 14,
              fontWeight: 600,
              color: color.ink900,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {humanize(entry.source)}
          </strong>
          {entry.multiplierBps > 10_000 ? (
            <Pill
              tone="yellow"
              style={{ fontSize: 9, padding: "1px 5px", letterSpacing: "0.04em" }}
            >
              {formatMultiplier(entry.multiplierBps)}
            </Pill>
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
 * Ledger teaser: the last five rows, then one row that opens the full list in a
 * sheet. The query (limit 10) is unchanged; the sheet renders whatever it returns.
 */
export function LedgerList({ entries, isLoading, errorText }: LedgerListProps) {
  const [open, setOpen] = useState(false);
  const preview = entries.slice(0, PREVIEW_ROWS);

  return (
    <section aria-labelledby="loyalty-ledger-title" style={{ minWidth: 0 }}>
      <Card padding={space.lg} style={{ display: "grid", gap: space.xs }}>
        <div
          style={{
            display: "flex",
            alignItems: "baseline",
            justifyContent: "space-between",
            gap: space.sm,
            paddingBottom: space.sm,
          }}
        >
          <h2 id="loyalty-ledger-title" style={type.sectionTitle}>
            Activity
          </h2>
          <span className="hd-tabular" style={type.meta}>
            {entries.length > 0 ? `${entries.length} entries` : "No entries"}
          </span>
        </div>

        {isLoading ? <StateLine>Loading activity…</StateLine> : null}
        {errorText ? <StateLine tone="error">{errorText}</StateLine> : null}
        {!isLoading && !errorText && entries.length === 0 ? (
          <StateLine>No activity yet.</StateLine>
        ) : null}

        {preview.length > 0 ? <LedgerRows entries={preview} /> : null}

        {entries.length > 0 ? (
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-haspopup="dialog"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: space.sm,
              width: "100%",
              minHeight: 48,
              marginTop: 2,
              padding: "10px 0 0",
              border: "none",
              borderTop: border.hairline,
              background: "transparent",
              color: color.ink900,
              fontFamily: font.body,
              fontSize: 14,
              fontWeight: 700,
              cursor: "pointer",
              textAlign: "left",
            }}
          >
            <span>View all {entries.length} entries</span>
            <Icon name="chevron" size={18} />
          </button>
        ) : null}
      </Card>

      <Sheet open={open} title="Ledger" onClose={() => setOpen(false)}>
        <p style={type.meta}>
          Most recent {entries.length} entries · every change is written to the ledger once.
        </p>
        <LedgerRows entries={entries} />
      </Sheet>
    </section>
  );
}
