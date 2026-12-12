import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";

import {
  Badge,
  CardContent,
  Input,
  Label,
  Select,
  ShadcnButton,
  ShadcnCard,
  SkeletonCard,
} from "@resort/ui";

import {
  createTeamMember,
  deleteTeamMember,
  fetchTeam,
  loyaltyQueryKeys,
  setTeamMemberActive,
  updateTeamMember,
} from "../lib/api.js";
import type {
  CreatableTeamRole,
  CreateTeamMemberInput,
  Property,
  TeamMember,
  TeamRole,
  UpdateTeamMemberInput,
} from "../lib/api.js";
import { createIdempotencyKey, describeError } from "../lib/graphql.js";
import { color, fieldErrorStyle, fieldStyle, font, space, srOnlyStyle, type } from "../theme.js";
import { Notice } from "./Notice.js";

export type TeamSectionProps = {
  role: "PROPERTY_ADMIN" | "GROUP_ADMIN";
  propertyId?: string;
  properties: Property[];
  accountId?: string;
};

type Feedback = { kind: "success" | "error"; message: string };

type FieldErrors = {
  displayName?: string;
  email?: string;
  password?: string;
  propertyId?: string;
};

type EditFieldErrors = {
  displayName?: string;
  password?: string;
};

/** The row currently open for editing, seeded from the roster. */
type EditState = {
  member: TeamMember;
  displayName: string;
  role: CreatableTeamRole;
  password: string;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const CREATABLE_ROLES: { value: CreatableTeamRole; label: string }[] = [
  { value: "STAFF", label: "Staff" },
  { value: "PROPERTY_ADMIN", label: "Property admin" },
];

const ROLE_LABEL: Record<TeamRole, string> = {
  GUEST: "Guest",
  STAFF: "Staff",
  PROPERTY_ADMIN: "Property admin",
  GROUP_ADMIN: "Group admin",
};

function errorInputStyle(invalid: boolean) {
  return invalid ? { borderColor: color.red } : undefined;
}

function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div style={fieldStyle}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? (
        <p role="alert" style={fieldErrorStyle}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

function statusLabel(member: TeamMember): string {
  if (member.status === "ACTIVE") return "Active";
  if (member.status === "SUSPENDED") return "Suspended";
  return "Deleted";
}

function statusVariant(member: TeamMember): "success" | "red" | "quiet" {
  if (member.status === "ACTIVE") return "success";
  if (member.status === "SUSPENDED") return "red";
  return "quiet";
}

/**
 * Team roster + lifecycle. The server is authoritative about scope: a
 * PROPERTY_ADMIN is pinned to its own property, may only create/delete STAFF
 * and never touches a group admin; GROUP_ADMIN picks a property and either
 * staff role.
 */
export function TeamSection({ role, propertyId, properties, accountId }: TeamSectionProps) {
  const queryClient = useQueryClient();
  const isGroupAdmin = role === "GROUP_ADMIN";

  const [scopePropertyId, setScopePropertyId] = useState<string>(propertyId ?? "");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newRole, setNewRole] = useState<CreatableTeamRole>("STAFF");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [editing, setEditing] = useState<EditState | null>(null);
  const [editFieldErrors, setEditFieldErrors] = useState<EditFieldErrors>({});
  const [editError, setEditError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Default the group picker once the property list arrives.
  useEffect(() => {
    if (!isGroupAdmin) return;
    if (scopePropertyId) return;
    const fallback = propertyId ?? properties[0]?.id;
    if (fallback) setScopePropertyId(fallback);
  }, [isGroupAdmin, scopePropertyId, propertyId, properties]);

  const scopedPropertyId = isGroupAdmin ? scopePropertyId : propertyId;
  const roles = isGroupAdmin
    ? CREATABLE_ROLES
    : CREATABLE_ROLES.filter((option) => option.value === "STAFF");
  // A property admin can grant STAFF only; the role selector is withheld on
  // every row it may edit, so a stored role is never silently rewritten.
  const editRoleOptions = roles;

  const teamQuery = useQuery({
    queryKey: loyaltyQueryKeys.team(scopedPropertyId ?? null),
    queryFn: ({ signal }) => fetchTeam(scopedPropertyId, signal),
    enabled: Boolean(scopedPropertyId),
    retry: 1,
  });

  // Defensive filter: a property admin never manages group admins even if the
  // server ever widened `team(propertyId)` by accident.
  const members = (teamQuery.data ?? []).filter(
    (member) => isGroupAdmin || member.role !== "GROUP_ADMIN",
  );

  const invalidateTeam = () => {
    void queryClient.invalidateQueries({
      queryKey: loyaltyQueryKeys.team(scopedPropertyId ?? null),
    });
  };

  const createMutation = useMutation({
    mutationFn: (input: CreateTeamMemberInput) =>
      createTeamMember(input, createIdempotencyKey()),
    retry: 0,
    onSuccess: (member) => {
      setFeedback({
        kind: "success",
        message: `${member.displayName} added as ${ROLE_LABEL[member.role]}.`,
      });
      setDisplayName("");
      setEmail("");
      setPassword("");
      invalidateTeam();
    },
    onError: (error) => setFeedback({ kind: "error", message: describeError(error) }),
  });

  const toggleMutation = useMutation({
    mutationFn: (input: { member: TeamMember; active: boolean }) =>
      setTeamMemberActive(input.member.id, input.active),
    onSuccess: (updated) => {
      const member = teamQuery.data?.find((row) => row.id === updated.id);
      setFeedback({
        kind: "success",
        message: `${member?.displayName ?? "Member"} is now ${
          updated.status === "ACTIVE" ? "active" : "suspended"
        }.`,
      });
      invalidateTeam();
    },
    onError: (error) => setFeedback({ kind: "error", message: describeError(error) }),
  });

  const updateMutation = useMutation({
    mutationFn: (input: UpdateTeamMemberInput) =>
      updateTeamMember(input, createIdempotencyKey()),
    retry: 0,
    onSuccess: (member) => {
      setFeedback({
        kind: "success",
        message: `${member.displayName} updated.`,
      });
      setEditing(null);
      setEditFieldErrors({});
      setEditError(null);
      invalidateTeam();
    },
    onError: (error) => setEditError(describeError(error)),
  });

  const deleteMutation = useMutation({
    mutationFn: (member: TeamMember) => deleteTeamMember(member.id),
    retry: 0,
    onSuccess: (deleted, member) => {
      setFeedback(
        deleted
          ? { kind: "success", message: `${member.displayName} deleted.` }
          : { kind: "error", message: "The member was not deleted." },
      );
      if (editing?.member.id === member.id) setEditing(null);
      setConfirmDeleteId(null);
      invalidateTeam();
    },
    onError: (error) => {
      setFeedback({ kind: "error", message: describeError(error) });
      setConfirmDeleteId(null);
    },
  });

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFeedback(null);

    const nextErrors: FieldErrors = {};
    const name = displayName.trim();
    const mail = email.trim();

    if (name.length < 2) nextErrors.displayName = "Enter the member's name.";
    if (!mail) nextErrors.email = "Enter an email address.";
    else if (!EMAIL_PATTERN.test(mail)) nextErrors.email = "Enter a valid email address.";
    if (password.length < 8) nextErrors.password = "Use at least 8 characters.";
    if (!scopedPropertyId) nextErrors.propertyId = "Choose a property first.";

    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    if (!scopedPropertyId) return;

    createMutation.mutate({
      email: mail,
      password,
      displayName: name,
      role: newRole,
      propertyId: scopedPropertyId,
    });
  };

  const pendingToggleId = toggleMutation.isPending ? toggleMutation.variables?.member.id : undefined;
  const pendingDeleteId = deleteMutation.isPending ? deleteMutation.variables?.id : undefined;

  const startEdit = (member: TeamMember) => {
    if (member.role !== "STAFF" && member.role !== "PROPERTY_ADMIN") return;
    setEditing({
      member,
      displayName: member.displayName,
      role: member.role,
      password: "",
    });
    setEditFieldErrors({});
    setEditError(null);
    setConfirmDeleteId(null);
    setFeedback(null);
  };

  const cancelEdit = () => {
    setEditing(null);
    setEditFieldErrors({});
    setEditError(null);
  };

  const handleEditSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editing) return;
    setEditError(null);

    const nextErrors: EditFieldErrors = {};
    const name = editing.displayName.trim();
    if (name.length < 2) nextErrors.displayName = "Enter the member's name.";
    if (editing.password.length > 0 && editing.password.length < 8) {
      nextErrors.password = "Use at least 8 characters.";
    }

    setEditFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    // A property admin never sends a role for a peer property admin: the
    // selector is withheld, so the stored role must stay untouched.
    const canChangeRole = isGroupAdmin;
    const input: UpdateTeamMemberInput = {
      accountId: editing.member.id,
      displayName: name,
    };
    if (canChangeRole) input.role = editing.role;
    if (editing.password.length > 0) input.password = editing.password;

    updateMutation.mutate(input);
  };

  return (
    <section
      aria-labelledby="loyalty-team-title"
      style={{ display: "grid", gap: space.md, minWidth: 0, paddingTop: space.md }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: space.sm,
        }}
      >
        <h3 id="loyalty-team-title" style={type.sectionTitle}>
          Team
        </h3>
        <Badge variant="quiet">{isGroupAdmin ? "Group admin" : "Property admin"}</Badge>
      </div>

      {isGroupAdmin ? (
        <Field id="team-property" label="Property">
          <Select
            id="team-property"
            value={scopePropertyId}
            onChange={(event) => setScopePropertyId(event.target.value)}
          >
            {properties.map((property) => (
              <option key={property.id} value={property.id}>
                {property.name}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}

      {feedback ? (
        <Notice tone={feedback.kind} live>
          {feedback.message}
        </Notice>
      ) : null}

      {!scopedPropertyId ? (
        <Notice tone="error">No property in scope, so the team cannot be listed.</Notice>
      ) : null}

      {scopedPropertyId && teamQuery.isPending ? (
        <div
          aria-busy="true"
          style={{ display: "grid", gap: space.sm, minWidth: 0 }}
        >
          <span role="status" style={srOnlyStyle}>
            Loading team…
          </span>
          {[0, 1, 2].map((index) => (
            <SkeletonCard key={index} lines={2} titleHeight={12} />
          ))}
        </div>
      ) : null}
      {teamQuery.isError ? (
        <Notice tone="error">{describeError(teamQuery.error)}</Notice>
      ) : null}

      {teamQuery.isSuccess && members.length === 0 ? (
        <p style={type.meta}>No team members at this property yet.</p>
      ) : null}

      {members.length > 0 ? (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: space.sm }}>
          {members.map((member) => {
            const isSelf = member.id === accountId;
            const canManage = !isSelf && member.role !== "GROUP_ADMIN";
            // Server rule: a property admin may only delete STAFF at its own property.
            const canDelete = canManage && (isGroupAdmin || member.role === "STAFF");
            const active = member.status === "ACTIVE";
            const busy = pendingToggleId === member.id;
            const deleting = pendingDeleteId === member.id;
            const confirming = confirmDeleteId === member.id;
            const editTarget = editing && editing.member.id === member.id ? editing : null;
            const roleEditable = isGroupAdmin;
            return (
              <li key={member.id} style={{ minWidth: 0 }}>
                <ShadcnCard className="hd-ui-card-flat">
                  <CardContent style={{ display: "grid", gap: 8, padding: "12px 14px" }}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "flex-start",
                        justifyContent: "space-between",
                        gap: space.sm,
                      }}
                    >
                      <div style={{ display: "grid", gap: 2, minWidth: 0 }}>
                        <strong
                          style={{
                            fontFamily: font.body,
                            fontSize: 14,
                            fontWeight: 650,
                            color: color.ink900,
                          }}
                        >
                          {member.displayName}
                          {isSelf ? (
                            <span style={{ fontWeight: 500, color: color.ink400 }}> · you</span>
                          ) : null}
                        </strong>
                        <span
                          style={{
                            fontSize: 12,
                            color: color.ink600,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {member.email}
                        </span>
                      </div>
                      <Badge variant={member.role === "PROPERTY_ADMIN" ? "blue" : "quiet"}>
                        {ROLE_LABEL[member.role]}
                      </Badge>
                    </div>

                    {editTarget ? (
                      <form
                        onSubmit={handleEditSubmit}
                        noValidate
                        aria-label={`Edit ${member.displayName}`}
                        style={{ display: "grid", gap: space.sm }}
                      >
                        <Field
                          id={`team-edit-name-${member.id}`}
                          label="Display name"
                          error={editFieldErrors.displayName}
                        >
                          <Input
                            id={`team-edit-name-${member.id}`}
                            type="text"
                            autoComplete="off"
                            value={editTarget.displayName}
                            aria-invalid={editFieldErrors.displayName ? true : undefined}
                            onChange={(event) =>
                              setEditing({ ...editTarget, displayName: event.target.value })
                            }
                            style={errorInputStyle(Boolean(editFieldErrors.displayName))}
                          />
                        </Field>

                        {roleEditable ? (
                          <Field id={`team-edit-role-${member.id}`} label="Role">
                            <Select
                              id={`team-edit-role-${member.id}`}
                              value={editTarget.role}
                              onChange={(event) =>
                                setEditing({
                                  ...editTarget,
                                  role: event.target.value as CreatableTeamRole,
                                })
                              }
                            >
                              {editRoleOptions.map((option) => (
                                <option key={option.value} value={option.value}>
                                  {option.label}
                                </option>
                              ))}
                            </Select>
                          </Field>
                        ) : (
                          <p style={{ ...type.meta, margin: 0 }}>
                            Role {ROLE_LABEL[member.role]} · unchanged here.
                          </p>
                        )}

                        <Field
                          id={`team-edit-password-${member.id}`}
                          label="New password (optional)"
                          error={editFieldErrors.password}
                        >
                          <Input
                            id={`team-edit-password-${member.id}`}
                            type="password"
                            autoComplete="new-password"
                            value={editTarget.password}
                            aria-invalid={editFieldErrors.password ? true : undefined}
                            onChange={(event) =>
                              setEditing({ ...editTarget, password: event.target.value })
                            }
                            style={errorInputStyle(Boolean(editFieldErrors.password))}
                            placeholder="Leave blank to keep current"
                          />
                        </Field>

                        {editError ? <Notice tone="error">{editError}</Notice> : null}

                        <div style={{ display: "flex", flexWrap: "wrap", gap: space.sm }}>
                          <ShadcnButton type="submit" disabled={updateMutation.isPending}>
                            {updateMutation.isPending ? "Saving…" : "Save member"}
                          </ShadcnButton>
                          <ShadcnButton
                            type="button"
                            variant="ghost"
                            disabled={updateMutation.isPending}
                            onClick={cancelEdit}
                          >
                            Cancel
                          </ShadcnButton>
                        </div>
                      </form>
                    ) : confirming ? (
                      <div
                        role="group"
                        aria-label={`Delete ${member.displayName}`}
                        style={{ display: "grid", gap: space.sm, paddingTop: 2 }}
                      >
                        <p style={{ ...type.meta, margin: 0, fontWeight: 700 }}>Delete member?</p>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: space.sm }}>
                          <ShadcnButton
                            type="button"
                            variant="danger"
                            size="sm"
                            disabled={deleting}
                            onClick={() => deleteMutation.mutate(member)}
                          >
                            {deleting ? "Deleting…" : "Confirm delete"}
                          </ShadcnButton>
                          <ShadcnButton
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={deleting}
                            onClick={() => setConfirmDeleteId(null)}
                          >
                            Cancel
                          </ShadcnButton>
                        </div>
                      </div>
                    ) : (
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: space.sm,
                          flexWrap: "wrap",
                        }}
                      >
                        <Badge variant={statusVariant(member)}>{statusLabel(member)}</Badge>
                        <div
                          style={{
                            display: "flex",
                            flexWrap: "wrap",
                            alignItems: "center",
                            justifyContent: "flex-end",
                            gap: 4,
                          }}
                        >
                          {canManage ? (
                            <ShadcnButton
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => startEdit(member)}
                            >
                              Edit
                            </ShadcnButton>
                          ) : null}
                          {canManage ? (
                            <ShadcnButton
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={busy}
                              onClick={() => toggleMutation.mutate({ member, active: !active })}
                            >
                              {busy ? "Saving…" : active ? "Suspend" : "Activate"}
                            </ShadcnButton>
                          ) : null}
                          {canDelete ? (
                            <ShadcnButton
                              type="button"
                              variant="quiet"
                              size="sm"
                              onClick={() => {
                                setConfirmDeleteId(member.id);
                                setEditing(null);
                                setFeedback(null);
                              }}
                              style={{ color: color.red }}
                            >
                              Delete
                            </ShadcnButton>
                          ) : null}
                        </div>
                      </div>
                    )}
                  </CardContent>
                </ShadcnCard>
              </li>
            );
          })}
        </ul>
      ) : null}

      <ShadcnCard>
        <CardContent style={{ display: "grid", gap: space.md, padding: space.lg }}>
          <form
            onSubmit={handleSubmit}
            noValidate
            aria-label="Add team member"
            style={{ display: "grid", gap: space.md }}
          >
            <p style={type.eyebrow}>Add a member</p>

            <Field id="team-name" label="Full name" error={fieldErrors.displayName}>
              <Input
                id="team-name"
                type="text"
                autoComplete="off"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                aria-invalid={fieldErrors.displayName ? true : undefined}
                style={errorInputStyle(Boolean(fieldErrors.displayName))}
                placeholder="Jordan Lee"
              />
            </Field>

            <Field id="team-email" label="Email" error={fieldErrors.email}>
              <Input
                id="team-email"
                type="email"
                autoComplete="off"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                aria-invalid={fieldErrors.email ? true : undefined}
                style={errorInputStyle(Boolean(fieldErrors.email))}
                placeholder="jordan@resort.example"
              />
            </Field>

            <Field id="team-password" label="Temporary password" error={fieldErrors.password}>
              <Input
                id="team-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                aria-invalid={fieldErrors.password ? true : undefined}
                style={errorInputStyle(Boolean(fieldErrors.password))}
                placeholder="••••••••"
              />
            </Field>

            <Field id="team-role" label="Role">
              <Select
                id="team-role"
                value={newRole}
                onChange={(event) => setNewRole(event.target.value as CreatableTeamRole)}
              >
                {roles.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </Field>

            {fieldErrors.propertyId ? (
              <p role="alert" style={fieldErrorStyle}>
                {fieldErrors.propertyId}
              </p>
            ) : null}

            <ShadcnButton
              type="submit"
              disabled={createMutation.isPending}
              style={{ width: "100%" }}
            >
              {createMutation.isPending ? "Adding…" : "Add member"}
            </ShadcnButton>
          </form>
        </CardContent>
      </ShadcnCard>
    </section>
  );
}
