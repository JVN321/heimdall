import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Icon,
  Input,
  Label,
  Select,
  Separator,
  ShadcnButton as Button,
  color,
} from "@resort/ui";

import {
  adminQueryKeys,
  createTeamMember,
  deleteTeamMember,
  fetchTeam,
  setTeamMemberActive,
  updateTeamMember,
  type TeamMember,
} from "../lib/admin.js";
import type { AccountRole, Property } from "../lib/auth.js";
import { describeError } from "../lib/graphql.js";
import { LoadingRegion, RowSkeletons } from "../components/Skeletons.js";
import { EmptyRow, PageHeader } from "./shared.js";

const ROLE_LABEL: Record<AccountRole, string> = {
  GUEST: "Guest",
  STAFF: "Staff",
  PROPERTY_ADMIN: "Property admin",
  GROUP_ADMIN: "Group admin",
};

/** Only these two are managed from this console (the server enforces it too). */
type ManagedRole = "STAFF" | "PROPERTY_ADMIN";

function MemberRow({
  member,
  propertyName,
  canAssignRole,
  onDone,
}: {
  member: TeamMember;
  propertyName: string | null;
  canAssignRole: boolean;
  onDone: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [name, setName] = useState(member.displayName);
  const [role, setRole] = useState<ManagedRole>(
    member.role === "PROPERTY_ADMIN" ? "PROPERTY_ADMIN" : "STAFF",
  );

  const saveMutation = useMutation({
    mutationFn: updateTeamMember,
    onSuccess: () => {
      setEditing(false);
      onDone();
    },
  });

  const suspendMutation = useMutation({
    mutationFn: setTeamMemberActive,
    onSuccess: onDone,
  });

  const deleteMutation = useMutation({
    mutationFn: deleteTeamMember,
    onSuccess: onDone,
  });

  const status = member.status;
  const error = saveMutation.error ?? suspendMutation.error ?? deleteMutation.error;

  return (
    <li
      style={{
        display: "grid",
        gap: 8,
        padding: "12px 0",
        borderBottom: "1px solid var(--hd-hairline)",
      }}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <div style={{ display: "grid", gap: 2, minWidth: 0 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span style={{ fontWeight: 700, fontSize: 14 }}>{member.displayName}</span>
            <Badge variant={status === "ACTIVE" ? "success" : "yellow"}>
              {status === "ACTIVE" ? "Active" : "Suspended"}
            </Badge>
            <Badge variant="quiet">{ROLE_LABEL[member.role]}</Badge>
          </span>
          <span style={{ fontSize: 12, color: color.ink400 }}>
            {member.email}
            {propertyName ? ` · ${propertyName}` : ""}
          </span>
        </div>

        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setConfirmDelete(false);
              setEditing((next) => !next);
            }}
          >
            <Icon name="edit" size={14} />
            {editing ? "Cancel" : "Edit member"}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={suspendMutation.isPending}
            onClick={() =>
              suspendMutation.mutate({ accountId: member.id, active: status !== "ACTIVE" })
            }
          >
            <Icon name={status === "ACTIVE" ? "ban" : "check"} size={14} />
            {status === "ACTIVE" ? "Suspend" : "Activate"}
          </Button>
          {confirmDelete ? (
            <Button
              variant="destructive"
              size="sm"
              disabled={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate(member.id)}
            >
              {deleteMutation.isPending ? "Deleting…" : "Confirm delete"}
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Delete ${member.displayName}`}
              onClick={() => setConfirmDelete(true)}
            >
              <Icon name="trash" size={14} />
              Delete
            </Button>
          )}
        </div>
      </div>

      {editing ? (
        <div className="hd-form-grid" style={{ paddingTop: 4 }}>
          <div style={{ display: "grid", gap: 4 }}>
            <Label htmlFor={`team-edit-name-${member.id}`}>Display name</Label>
            <Input
              id={`team-edit-name-${member.id}`}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          {canAssignRole ? (
            <div style={{ display: "grid", gap: 4 }}>
              <Label htmlFor={`team-edit-role-${member.id}`}>Role</Label>
              <Select
                id={`team-edit-role-${member.id}`}
                value={role}
                onChange={(event) => setRole(event.target.value as ManagedRole)}
              >
                <option value="STAFF">Staff</option>
                <option value="PROPERTY_ADMIN">Property admin</option>
              </Select>
            </div>
          ) : null}
          <Button
            variant="secondary"
            disabled={saveMutation.isPending || name.trim().length < 2}
            onClick={() =>
              saveMutation.mutate({
                accountId: member.id,
                displayName: name.trim(),
                ...(canAssignRole ? { role } : {}),
              })
            }
          >
            {saveMutation.isPending ? "Saving…" : "Save member"}
          </Button>
        </div>
      ) : null}

      {error ? (
        <p role="alert" style={{ margin: 0, fontSize: 12, color: color.red }}>
          {describeError(error)}
        </p>
      ) : null}
    </li>
  );
}

export function TeamPanel({
  role,
  propertyId,
  properties,
}: {
  role: AccountRole;
  propertyId: string | null;
  properties: readonly Property[];
}) {
  const isGroupAdmin = role === "GROUP_ADMIN";
  const queryClient = useQueryClient();

  const teamQuery = useQuery({
    queryKey: adminQueryKeys.team(isGroupAdmin ? null : propertyId),
    queryFn: () => fetchTeam(isGroupAdmin ? null : propertyId),
    staleTime: 20_000,
  });

  const selectableProperties = properties.filter((property) => property.status !== "ARCHIVED");
  const [draftPropertyId, setDraftPropertyId] = useState<string | null>(propertyId);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [roleDraft, setRoleDraft] = useState<ManagedRole>("STAFF");

  const targetPropertyId = isGroupAdmin ? (draftPropertyId ?? selectableProperties[0]?.id ?? null) : propertyId;
  const propertyName = (id: string | null): string | null =>
    id === null ? null : (properties.find((property) => property.id === id)?.name ?? null);

  // A property admin sees only its own roster, so a create there always pins
  // the account to that property regardless of the form state.
  const createMutation = useMutation({
    mutationFn: createTeamMember,
    onSuccess: () => {
      setName("");
      setEmail("");
      setPassword("");
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.team(isGroupAdmin ? null : propertyId),
      });
      void queryClient.invalidateQueries({ queryKey: ["team"] });
    },
  });

  const canSubmit =
    name.trim().length >= 2 &&
    email.trim().length > 3 &&
    password.length >= 8 &&
    targetPropertyId !== null;

  const submit = (): void => {
    if (!canSubmit || targetPropertyId === null) return;
    createMutation.mutate({
      displayName: name.trim(),
      email: email.trim(),
      password,
      role: roleDraft,
      propertyId: targetPropertyId,
    });
  };

  const refresh = (): void => {
    void queryClient.invalidateQueries({
      queryKey: adminQueryKeys.team(isGroupAdmin ? null : propertyId),
    });
    void queryClient.invalidateQueries({ queryKey: ["team"] });
  };

  const members = teamQuery.data ?? [];

  return (
    <div className="hd-grid">
      <PageHeader
        eyebrow="Team"
        title={isGroupAdmin ? "Group team" : "Property team"}
        description={
          isGroupAdmin
            ? "Staff and property admins across every property."
            : "Staff and property admins at this property."
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Add member</CardTitle>
        </CardHeader>
        <CardContent style={{ display: "grid", gap: 12 }}>
          <div className="hd-form-grid">
            <div style={{ display: "grid", gap: 4 }}>
              <Label htmlFor="team-name">Full name</Label>
              <Input
                id="team-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Front desk lead"
              />
            </div>
            <div className="hd-form-span-2" style={{ display: "grid", gap: 4 }}>
              <Label htmlFor="team-email">Email</Label>
              <Input
                id="team-email"
                type="email"
                autoCapitalize="off"
                spellCheck={false}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="name@resort.example"
              />
            </div>
            <div style={{ display: "grid", gap: 4 }}>
              <Label htmlFor="team-password">Password</Label>
              <Input
                id="team-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="8+ characters"
              />
            </div>
            <div style={{ display: "grid", gap: 4 }}>
              <Label htmlFor="team-role">Role</Label>
              <Select
                id="team-role"
                value={roleDraft}
                onChange={(event) => setRoleDraft(event.target.value as ManagedRole)}
              >
                <option value="STAFF">Staff</option>
                <option value="PROPERTY_ADMIN">Property admin</option>
              </Select>
            </div>
            {isGroupAdmin ? (
              <div style={{ display: "grid", gap: 4 }}>
                <Label htmlFor="team-property">Property</Label>
                <Select
                  id="team-property"
                  value={targetPropertyId ?? ""}
                  onChange={(event) => setDraftPropertyId(event.target.value || null)}
                >
                  {selectableProperties.map((property) => (
                    <option key={property.id} value={property.id}>
                      {property.name}
                    </option>
                  ))}
                </Select>
              </div>
            ) : null}
            <Button
              className="hd-form-span-2"
              variant="primary"
              disabled={!canSubmit || createMutation.isPending}
              onClick={submit}
            >
              <Icon name="plus" size={16} />
              {createMutation.isPending ? "Adding…" : "Add member"}
            </Button>
          </div>
          {createMutation.isError ? (
            <p role="alert" style={{ margin: 0, fontSize: 12.5, color: color.red }}>
              {describeError(createMutation.error)}
            </p>
          ) : null}
          {createMutation.isSuccess ? (
            <p role="status" style={{ margin: 0, fontSize: 12.5, color: color.green }}>
              Member added.
            </p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Roster</CardTitle>
        </CardHeader>
        <CardContent style={{ paddingTop: 4 }}>
          <Separator />
          {teamQuery.isPending ? (
            <LoadingRegion label="Loading the roster">
              <RowSkeletons rows={4} />
            </LoadingRegion>
          ) : null}
          {teamQuery.isError ? (
            <EmptyRow>{describeError(teamQuery.error)}</EmptyRow>
          ) : null}
          {teamQuery.isSuccess && members.length === 0 ? (
            <EmptyRow>No team members yet.</EmptyRow>
          ) : null}
          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {members.map((member) => (
              <MemberRow
                key={member.id}
                member={member}
                propertyName={isGroupAdmin ? propertyName(member.propertyId) : null}
                canAssignRole={isGroupAdmin}
                onDone={refresh}
              />
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
