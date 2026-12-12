import type { LedgerEntry } from "../lib/api.js";
import { formatDateTime, formatMoney, formatPoints } from "../lib/format.js";
import { formatMultiplier } from "../lib/tier.js";
import { badgeStyle, cardStyle, mutedStyle, sectionTitleStyle, theme } from "../theme.js";

export type LedgerListProps = {
  entries: LedgerEntry[];
  isLoading: boolean;
  errorText: string | null;
};

export function LedgerList({ entries, isLoading, errorText }: LedgerListProps) {
  return (
    <section style={cardStyle} aria-labelledby="loyalty-ledger-title">
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
        <h2 id="loyalty-ledger-title" style={sectionTitleStyle}>
          Recent activity
        </h2>
        <span style={{ ...mutedStyle, fontSize: 11, alignSelf: "center" }}>
          Last {entries.length || 10} ledger entries
        </span>
      </div>

      {isLoading ? <p style={mutedStyle}>Loading ledger…</p> : null}
      {errorText ? <p style={{ ...mutedStyle, color: theme.danger }}>{errorText}</p> : null}
      {!isLoading && !errorText && entries.length === 0 ? (
        <p style={mutedStyle}>
          No activity yet. Points from stays, dining, shows and spa visits land here.
        </p>
      ) : null}

      {entries.length > 0 ? (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 2 }}>
          {entries.map((entry) => (
            <li
              key={entry.id}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                padding: "10px 0",
                borderBottom: `1px solid ${theme.border}`,
              }}
            >
              <div style={{ display: "grid", gap: 4, minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <span style={{ fontWeight: 600, fontSize: 13 }}>{entry.source}</span>
                  {entry.multiplierBps > 10_000 ? (
                    <span style={badgeStyle} title={`${entry.multiplierBps} multiplier bps`}>
                      {formatMultiplier(entry.multiplierBps)}
                    </span>
                  ) : null}
                </div>
                <p style={{ ...mutedStyle, fontSize: 12 }}>
                  {formatDateTime(entry.createdAt)}
                  {entry.moneyCents != null ? ` · ${formatMoney(entry.moneyCents)}` : ""}
                </p>
              </div>
              <span
                style={{
                  fontWeight: 700,
                  whiteSpace: "nowrap",
                  color: entry.entryType === "CREDIT" ? theme.positive : theme.negative,
                }}
              >
                {entry.entryType === "CREDIT" ? "+" : "−"}
                {formatPoints(entry.points)} pts
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
