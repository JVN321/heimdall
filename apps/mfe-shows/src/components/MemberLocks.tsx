import { useId, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  ShadcnButton,
  Input,
  Label,
  Skeleton,
  color,
} from "@resort/ui";

import {
  fetchMemberLocks,
  normalizeMemberLockSearch,
  queryKeys,
  unlockMember,
  type MemberLock,
} from "../lib/api.js";
import { describeError, isUnauthorizedError } from "../lib/graphql.js";
import { formatDateTime, formatMoney } from "../lib/format.js";
import {
  eyebrowStyle,
  mutedTextStyle,
  noticeSurface,
  sectionHeadingStyle,
  srOnlyStyle,
} from "../lib/theme.js";

/**
 * Support reads one line per member: spent against the cap today, the property
 * that hit the limit, and when the lock landed. Null cap means the property
 * runs uncapped, so the amount is reported without a denominator.
 */
function spendSummary(row: MemberLock): string {
  const spent = formatMoney(row.spentTodayCents);
  if (row.dailyCapCents == null) return `${spent} spent today`;
  return `${spent} of ${formatMoney(row.dailyCapCents)} today`;
}

function LockRow({
  row,
  pending,
  onUnlock,
}: {
  row: MemberLock;
  pending: boolean;
  onUnlock: (accountId: string) => void;
}) {
  return (
    <li
      style={{
        listStyle: "none",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        flexWrap: "wrap",
        gap: 10,
        padding: "10px 0",
        borderBottom: `1px solid ${color.lineSoft}`,
      }}
    >
      <div style={{ display: "grid", gap: 3, minWidth: 0, flex: "1 1 220px" }}>
        <span
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            flexWrap: "wrap",
            fontSize: 14,
            fontWeight: 600,
          }}
        >
          {row.displayName}
          <Badge variant="red">Locked</Badge>
        </span>
        {row.email ? (
          <span style={{ fontSize: 11.5, color: color.ink400, overflowWrap: "anywhere" }}>
            {row.email}
          </span>
        ) : null}
        <span
          className="hd-tabular"
          style={{ fontSize: 11.5, color: color.ink600, lineHeight: 1.4 }}
        >
          {spendSummary(row)}
          {row.propertyName ? ` · ${row.propertyName}` : ""}
          {row.lockedAt ? ` · Locked ${formatDateTime(row.lockedAt)}` : ""}
        </span>
      </div>
      <ShadcnButton
        type="button"
        size="sm"
        variant="ghost"
        aria-label={`Unlock ${row.displayName}`}
        onClick={() => onUnlock(row.accountId)}
        disabled={pending}
        style={{ minHeight: 44, minWidth: 96 }}
      >
        {pending ? "Unlocking…" : "Unlock"}
      </ShadcnButton>
    </li>
  );
}

/**
 * Staff support tool for group-scoped play-limit locks. Unlocking is a
 * consequential action: it clears the lock and today's spend, which is exactly
 * what the confirmation reports back.
 */
export function MemberLocks() {
  const queryClient = useQueryClient();
  const searchId = useId();
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [confirmation, setConfirmation] = useState<string | null>(null);

  const locksQuery = useQuery({
    queryKey: queryKeys.memberLocks(search),
    queryFn: () => fetchMemberLocks(search),
    staleTime: 15_000,
    retry: 1,
  });

  const unlock = useMutation({
    mutationFn: (accountId: string) => unlockMember(accountId),
    retry: 0,
    onSuccess: (row) => {
      setConfirmation(
        `Lock cleared for ${row.displayName}. Today's spend is reset to zero, so top-ups resume.`,
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.memberLocksRoot });
      void queryClient.invalidateQueries({ queryKey: queryKeys.wallet });
    },
  });

  const submitSearch = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    setSearch(searchInput.trim());
  };

  const rows = locksQuery.data ?? [];
  const activeSearch = normalizeMemberLockSearch(search);
  const unauthorized = isUnauthorizedError(locksQuery.error);

  return (
    <section
      aria-labelledby="staff-member-locks"
      style={{
        minWidth: 0,
        paddingTop: 16,
        borderTop: `1px solid ${color.lineSoft}`,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          justifyContent: "space-between",
          gap: 10,
          flexWrap: "wrap",
        }}
      >
        <div style={{ minWidth: 0 }}>
          <p style={eyebrowStyle}>Staff · Support</p>
          <h3 id="staff-member-locks" style={{ ...sectionHeadingStyle, fontSize: 17 }}>
            Member locks
          </h3>
        </div>
        {locksQuery.data ? (
          <Badge variant={rows.length === 0 ? "quiet" : "red"}>
            {rows.length === 0 ? "No locks" : `${rows.length} locked`}
          </Badge>
        ) : null}
      </div>
      <p style={{ ...mutedTextStyle, marginTop: 6, marginBottom: 0 }}>
        Unlocking clears the lock and today&apos;s spend, so top-ups resume.
      </p>

      <form
        onSubmit={submitSearch}
        style={{
          marginTop: 12,
          display: "flex",
          flexWrap: "wrap",
          gap: 8,
          alignItems: "end",
        }}
      >
        <div style={{ display: "grid", gap: 4, flex: "1 1 200px", minWidth: 0 }}>
          <Label htmlFor={`${searchId}-search`}>Search members</Label>
          <Input
            id={`${searchId}-search`}
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Email or name"
            autoComplete="off"
            spellCheck={false}
          />
        </div>
        <ShadcnButton type="submit" variant="ghost" style={{ minHeight: 44 }}>
          Search
        </ShadcnButton>
        <ShadcnButton
          type="button"
          variant="quiet"
          onClick={() => void locksQuery.refetch()}
          disabled={locksQuery.isFetching}
          style={{ minHeight: 44 }}
        >
          {locksQuery.isFetching ? "Refreshing…" : "Refresh"}
        </ShadcnButton>
      </form>

      {confirmation ? (
        <Alert
          role="status"
          style={{
            ...noticeSurface(color.green),
            marginTop: 12,
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          <AlertDescription style={{ flex: 1, minWidth: 0 }}>{confirmation}</AlertDescription>
          <ShadcnButton
            type="button"
            variant="quiet"
            size="sm"
            onClick={() => setConfirmation(null)}
            style={{ minHeight: 44 }}
          >
            Dismiss
          </ShadcnButton>
        </Alert>
      ) : null}

      {unlock.isError ? (
        <Alert
          style={{
            ...noticeSurface(color.red),
            marginTop: 12,
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          <div className="hd-ui-alert-body" style={{ flex: 1, minWidth: 0 }}>
            <AlertTitle>Unlock failed</AlertTitle>
            <AlertDescription>{describeError(unlock.error)}</AlertDescription>
          </div>
          <ShadcnButton
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => unlock.reset()}
            style={{ minHeight: 44 }}
          >
            Dismiss
          </ShadcnButton>
        </Alert>
      ) : null}

      {locksQuery.isError ? (
        <Alert
          style={{
            ...noticeSurface(color.red),
            marginTop: 12,
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          <div className="hd-ui-alert-body" style={{ flex: 1, minWidth: 0 }}>
            <AlertTitle>{unauthorized ? "Session expired" : "Member locks unavailable"}</AlertTitle>
            <AlertDescription>
              {unauthorized
                ? "Sign in again through the resort shell to manage member locks."
                : describeError(locksQuery.error)}
            </AlertDescription>
          </div>
          <ShadcnButton
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void locksQuery.refetch()}
            disabled={locksQuery.isFetching}
            style={{ minHeight: 44 }}
          >
            {locksQuery.isFetching ? "Retrying…" : "Retry"}
          </ShadcnButton>
        </Alert>
      ) : locksQuery.isPending ? (
        <div aria-busy="true" style={{ marginTop: 10, display: "grid" }}>
          <span role="status" style={srOnlyStyle}>
            Loading member locks…
          </span>
          {[0, 1, 2].map((index) => (
            <div
              key={index}
              aria-hidden="true"
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
                padding: "10px 0",
                borderBottom: `1px solid ${color.lineSoft}`,
              }}
            >
              <div style={{ display: "grid", gap: 6, flex: "1 1 200px" }}>
                <Skeleton width={`${40 + index * 9}%`} height={12} />
                <Skeleton width="62%" height={8} />
              </div>
              <Skeleton width={96} height={36} radius={10} />
            </div>
          ))}
        </div>
      ) : rows.length === 0 ? (
        <p style={{ ...mutedTextStyle, marginTop: 12, marginBottom: 0 }}>
          {activeSearch
            ? `No locked members match “${activeSearch}”.`
            : "No locked members."}
        </p>
      ) : (
        <ul style={{ margin: "8px 0 0", padding: 0 }}>
          {rows.map((row) => (
            <LockRow
              key={row.accountId}
              row={row}
              pending={unlock.isPending && unlock.variables === row.accountId}
              onUnlock={(accountId) => unlock.mutate(accountId)}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
