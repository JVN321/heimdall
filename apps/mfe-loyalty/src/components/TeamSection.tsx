import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { CSSProperties, FormEvent, ReactNode } from "react";

import { Button, Pill } from "@resort/ui";

import {
  createTeamMember,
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
import { border, color, font, inputStyle, radius, space, type } from "../theme.js";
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

const fieldStyle: CSSProperties = {
  ...inputStyle,
  maxWidth: "100%",
  minHeight: 48,
  padding: "0 12px",
  fontSize: 15,
};

function Field({
  id,
  label,
  children,
}: {
  id: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <label htmlFor={id} style={{ display: "grid", gap: 5 }}>
      <span style={{ ...type.eyebrow, letterSpacing: "0.1em" }}>{label}</span>
      {children}
    </label>
  );
}

function statusLabel(member: TeamMember): string {
  if (member.status === "ACTIVE") return "Active";
  if (member.status === "SUSPENDED") return "Suspended";
  return "Deleted";
}

/**
 * Team roster + creation. The server is authoritative about scope: a
 * PROPERTY_ADMIN is pinned to its own property and may only create STAFF,
 * while GROUP_ADMIN picks a property and either staff role.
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
  // A property admin can grant STAFF only; it may still rename/password a peer
  // property admin, but the role selector is withheld for that row.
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
    void queryClient.invalidateQueries({ queryKey: loyaltyQueryKeys.team(scopedPropertyId ?? null) });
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
    <section aria-labelledby="loyalty-team-title" style={{ display: "grid", gap: space.md, minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: space.sm }}>
        <h3 id="loyalty-team-title" style={type.sectionTitle}>
          Team
        </h3>
        <Pill tone="quiet">{isGroupAdmin ? "Group admin" : "Property admin"}</Pill>
      </div>

      {isGroupAdmin ? (
        <Field id="team-property" label="Property">
          <select
            id="team-property"
            value={scopePropertyId}
            onChange={(event) => setScopePropertyId(event.target.value)}
            style={fieldStyle}
          >
            {properties.map((property) => (
              <option key={property.id} value={property.id}>
                {property.name}
              </option>
            ))}
          </select>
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

      {scopedPropertyId && teamQuery.isPending ? <p style={type.meta}>Loading team…</p> : null}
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
            const canToggle = !isSelf && member.role !== "GROUP_ADMIN";
            const active = member.status === "ACTIVE";
            const busy = pendingToggleId === member.id;
            const editTarget =
              editing && editing.member.id === member.id ? editing : null;
            const roleEditable = isGroupAdmin;
            return (
              <li
                key={member.id}
                style={{
                  display: "grid",
                  gap: 8,
                  border: border.hairline,
                  borderRadius: radius.soft,
                  background: "rgba(255, 255, 255, 0.035)",
                  padding: "12px 14px",
                  minWidth: 0,
                }}
              >
                <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: space.sm }}>
                  <div style={{ display: "grid", gap: 2, minWidth: 0 }}>
                    <strong style={{ fontFamily: font.body, fontSize: 14, fontWeight: 700 }}>
                      {member.displayName}
                      {isSelf ? <span style={{ fontWeight: 500, color: color.ink400 }}> · you</span> : null}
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
                  <Pill tone={member.role === "PROPERTY_ADMIN" ? "blue" : "quiet"}>
                    {ROLE_LABEL[member.role]}
                  </Pill>
                </div>

                {editTarget ? (
                  <form
                    onSubmit={handleEditSubmit}
                    noValidate
                    aria-label={`Edit ${member.displayName}`}
                    style={{ display: "grid", gap: 9 }}
                  >
                    <Field id={`team-edit-name-${member.id}`} label="Display name">
                      <input
                        id={`team-edit-name-${member.id}`}
                        type="text"
                        autoComplete="off"
                        value={editTarget.displayName}
                        onChange={(event) =>
                          setEditing({ ...editTarget, displayName: event.target.value })
                        }
                        style={
                          editFieldErrors.displayName
                            ? { ...fieldStyle, borderColor: color.red }
                            : fieldStyle
                        }
                      />
                      {editFieldErrors.displayName ? (
                        <span role="alert" style={{ fontSize: 12, color: color.red }}>
                          {editFieldErrors.displayName}
                        </span>
                      ) : null}
                    </Field>

                    {roleEditable ? (
                      <Field id={`team-edit-role-${member.id}`} label="Role">
                        <select
                          id={`team-edit-role-${member.id}`}
                          value={editTarget.role}
                          onChange={(event) =>
                            setEditing({
                              ...editTarget,
                              role: event.target.value as CreatableTeamRole,
                            })
                          }
                          style={fieldStyle}
                        >
                          {editRoleOptions.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </Field>
                    ) : (
                      <p style={{ ...type.meta, margin: 0 }}>
                        Role: {ROLE_LABEL[member.role]} · unchanged here.
                      </p>
                    )}

                    <Field id={`team-edit-password-${member.id}`} label="New password (optional)">
                      <input
                        id={`team-edit-password-${member.id}`}
                        type="password"
                        autoComplete="new-password"
                        value={editTarget.password}
                        onChange={(event) =>
                          setEditing({ ...editTarget, password: event.target.value })
                        }
                        style={
                          editFieldErrors.password
                            ? { ...fieldStyle, borderColor: color.red }
                            : fieldStyle
                        }
                        placeholder="Leave blank to keep current"
                      />
                      {editFieldErrors.password ? (
                        <span role="alert" style={{ fontSize: 12, color: color.red }}>
                          {editFieldErrors.password}
                        </span>
                      ) : null}
                    </Field>

                    {editError ? <Notice tone="error">{editError}</Notice> : null}

                    <div style={{ display: "flex", flexWrap: "wrap", gap: space.sm }}>
                      <Button
                        type="submit"
                        disabled={updateMutation.isPending}
                        style={{ minHeight: 48 }}
                      >
                        {updateMutation.isPending ? "Saving…" : "Save member"}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        disabled={updateMutation.isPending}
                        onClick={cancelEdit}
                        style={{ minHeight: 48 }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </form>
                ) : (
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: space.sm }}>
                    <span
                      style={{
                        fontFamily: font.body,
                        fontSize: 11,
                        fontWeight: 700,
                        letterSpacing: "0.08em",
                        textTransform: "uppercase",
                        color: active ? color.green : color.red,
                      }}
                    >
                      {statusLabel(member)}
                    </span>
                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        justifyContent: "flex-end",
                        gap: 4,
                      }}
                    >
                      {canToggle ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => startEdit(member)}
                          style={{ minHeight: 48 }}
                        >
                          Edit member
                        </Button>
                      ) : null}
                      {canToggle ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={busy}
                          onClick={() => toggleMutation.mutate({ member, active: !active })}
                          style={{ minHeight: 48 }}
                        >
                          {busy ? "Saving…" : active ? "Suspend" : "Activate"}
                        </Button>
                      ) : null}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}

      <form
        onSubmit={handleSubmit}
        noValidate
        aria-label="Add team member"
        style={{
          display: "grid",
          gap: 9,
          borderTop: border.hairline,
          paddingTop: space.md,
        }}
      >
        <p style={{ ...type.eyebrow }}>Add a member</p>

        <Field id="team-name" label="Full name">
          <input
            id="team-name"
            type="text"
            autoComplete="off"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            style={fieldErrors.displayName ? { ...fieldStyle, borderColor: color.red } : fieldStyle}
            placeholder="Jordan Lee"
          />
          {fieldErrors.displayName ? (
            <span role="alert" style={{ fontSize: 12, color: color.red }}>
              {fieldErrors.displayName}
            </span>
          ) : null}
        </Field>

        <Field id="team-email" label="Email">
          <input
            id="team-email"
            type="email"
            autoComplete="off"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            style={fieldErrors.email ? { ...fieldStyle, borderColor: color.red } : fieldStyle}
            placeholder="jordan@demo.resort"
          />
          {fieldErrors.email ? (
            <span role="alert" style={{ fontSize: 12, color: color.red }}>
              {fieldErrors.email}
            </span>
          ) : null}
        </Field>

        <Field id="team-password" label="Temporary password">
          <input
            id="team-password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            style={fieldErrors.password ? { ...fieldStyle, borderColor: color.red } : fieldStyle}
            placeholder="••••••••"
          />
          {fieldErrors.password ? (
            <span role="alert" style={{ fontSize: 12, color: color.red }}>
              {fieldErrors.password}
            </span>
          ) : null}
        </Field>

        <Field id="team-role" label="Role">
          <select
            id="team-role"
            value={newRole}
            onChange={(event) => setNewRole(event.target.value as CreatableTeamRole)}
            style={fieldStyle}
          >
            {roles.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </Field>

        {fieldErrors.propertyId ? (
          <span role="alert" style={{ fontSize: 12, color: color.red }}>
            {fieldErrors.propertyId}
          </span>
        ) : null}

        <Button type="submit" disabled={createMutation.isPending} style={{ width: "100%", minHeight: 48 }}>
          {createMutation.isPending ? "Adding…" : "Add member"}
        </Button>
      </form>
    </section>
  );
}
