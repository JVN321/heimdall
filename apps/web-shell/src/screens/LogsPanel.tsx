import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Label,
  Select,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  color,
} from "@resort/ui";

import { adminQueryKeys, fetchAuditLogs } from "../lib/admin.js";
import type { AccountRole, Property } from "../lib/auth.js";
import { describeError } from "../lib/graphql.js";
import { LoadingRegion, RowSkeletons } from "../components/Skeletons.js";
import { EmptyRow, PageHeader, whenLabel } from "./shared.js";

const LIMIT = 60;

/**
 * Audit trail. The outbox names every state change, so this is the one screen
 * an operator can use to answer "who changed the earn rate at 3am".
 */
export function LogsPanel({
  role,
  propertyId,
  properties,
}: {
  role: AccountRole;
  propertyId: string | null;
  properties: readonly Property[];
}) {
  const isGroupAdmin = role === "GROUP_ADMIN";
  const [scope, setScope] = useState<string>(propertyId ?? "");

  const scopeId = isGroupAdmin ? (scope.length > 0 ? scope : null) : propertyId;

  const logsQuery = useQuery({
    queryKey: adminQueryKeys.auditLogs(scopeId),
    queryFn: () => fetchAuditLogs(scopeId, LIMIT),
    staleTime: 15_000,
  });

  const propertyName = (id: string | null): string => {
    if (id === null) return "Group";
    return properties.find((property) => property.id === id)?.name ?? id;
  };

  const rows = logsQuery.data ?? [];

  return (
    <div className="hd-grid">
      <PageHeader
        eyebrow="Audit log"
        title="Activity"
        description="Every property, account and booking change recorded by the platform."
      />

      {isGroupAdmin ? (
        <Card>
          <CardContent style={{ display: "grid", gap: 6 }}>
            <Label htmlFor="logs-property-filter">Property</Label>
            <Select
              id="logs-property-filter"
              value={scope}
              onChange={(event) => setScope(event.target.value)}
            >
              <option value="">All properties</option>
              {properties.map((property) => (
                <option key={property.id} value={property.id}>
                  {property.name}
                </option>
              ))}
            </Select>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Latest events</CardTitle>
        </CardHeader>
        <CardContent style={{ paddingTop: 6 }}>
          {logsQuery.isPending ? (
            <LoadingRegion label="Loading the audit trail">
              <RowSkeletons rows={5} />
            </LoadingRegion>
          ) : null}
          {logsQuery.isError ? <EmptyRow>{describeError(logsQuery.error)}</EmptyRow> : null}
          {logsQuery.isSuccess && rows.length === 0 ? (
            <EmptyRow>No events recorded yet.</EmptyRow>
          ) : null}

          {rows.length > 0 ? (
            <>
              <Table className="hd-logs-table">
                <TableHeader>
                  <TableRow>
                    <TableHead>When</TableHead>
                    <TableHead>Event</TableHead>
                    <TableHead>Summary</TableHead>
                    <TableHead>Property</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((entry) => (
                    <TableRow key={entry.id}>
                      <TableCell style={{ whiteSpace: "nowrap", color: color.ink400, fontSize: 12 }}>
                        {whenLabel(entry.createdAt)}
                      </TableCell>
                      <TableCell>
                        <Badge variant="quiet">{entry.eventType}</Badge>
                      </TableCell>
                      <TableCell>{entry.summary}</TableCell>
                      <TableCell style={{ color: color.ink400, fontSize: 12 }}>
                        {propertyName(entry.propertyId)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <ul className="hd-logs-list">
                {rows.map((entry) => (
                  <li key={entry.id}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                      <Badge variant="quiet">{entry.eventType}</Badge>
                      <span style={{ fontSize: 11.5, color: color.ink400, whiteSpace: "nowrap" }}>
                        {whenLabel(entry.createdAt)}
                      </span>
                    </div>
                    <p style={{ margin: "6px 0 0", fontSize: 13.5, lineHeight: 1.4 }}>
                      {entry.summary}
                    </p>
                    <p style={{ margin: "3px 0 0", fontSize: 11.5, color: color.ink400 }}>
                      {propertyName(entry.propertyId)}
                    </p>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
