import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";

import {
  Badge,
  Icon,
  Input,
  Label,
  Sheet,
  ShadcnButton as Button,
  ThemeToggle,
  authHeaders,
  clearSessionToken,
  color,
  font,
  getApiBase,
  setRuntimeApiBase,
  typeScale,
} from "@resort/ui";

import {
  changePassword,
  shellQueryKeys,
  updateProfile,
  type Account,
  type AccountRole,
  type Property,
} from "../lib/auth.js";
import { getNativeBridge, type NativeBridge } from "../lib/step-up.js";
import { coinsPerDollarLabel, occupancyLabel, offerBadgeLabel } from "../screens/shared.js";

const ROLE_LABEL: Record<AccountRole, string> = {
  GUEST: "Guest",
  STAFF: "Staff",
  PROPERTY_ADMIN: "Property admin",
  GROUP_ADMIN: "Group admin",
};

type ConnectionTest = {
  status: "idle" | "testing" | "ok" | "fail";
  detail: string;
};

/**
 * Native-only connection panel. The bundled APK ships its own web root, so the
 * operator points it at a reachable BFF (the emulator host by default) and the
 * shared runtime resolver repoints every GraphQL call and the SSE stream. The
 * probe runs a real query and reports the observed HTTP status.
 */
function ConnectionSection({ bridge }: { bridge: NativeBridge }) {
  const sameOrigin = typeof window === "undefined" ? "" : window.location.origin;
  const [savedBase, setSavedBase] = useState<string>(
    () => getApiBase() || bridge.getApiBase?.() || "",
  );
  const [draft, setDraft] = useState(savedBase);
  const [test, setTest] = useState<ConnectionTest>({ status: "idle", detail: "" });

  const trimmedDraft = draft.trim();
  const effectiveBase = (trimmedDraft.length > 0 ? trimmedDraft : savedBase || sameOrigin).replace(
    /\/+$/,
    "",
  );

  const applyServer = (): void => {
    const stored = setRuntimeApiBase(trimmedDraft.length > 0 ? trimmedDraft : null);
    setSavedBase(stored);
    // A token minted by the old origin must not travel to a new one.
    clearSessionToken();
    window.location.reload();
  };

  const testConnection = async (): Promise<void> => {
    if (effectiveBase.length === 0) {
      setTest({ status: "fail", detail: "No reachable origin is configured." });
      return;
    }
    setTest({ status: "testing", detail: `POST ${effectiveBase}/graphql` });
    try {
      const response = await fetch(`${effectiveBase}/graphql`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json",
          ...authHeaders(),
        },
        body: JSON.stringify({ query: "{ properties { id name } }" }),
      });
      const body = (await response.json().catch(() => null)) as {
        data?: { properties?: unknown[] };
        errors?: { message?: string }[];
      } | null;
      const count = body?.data?.properties?.length ?? 0;
      const graphQlError = body?.errors?.[0]?.message;
      const suffix = response.statusText.length > 0 ? ` ${response.statusText}` : "";
      setTest({
        status: response.ok && graphQlError === undefined ? "ok" : "fail",
        detail: graphQlError ?? `HTTP ${response.status}${suffix} · ${count} properties`,
      });
    } catch (error) {
      setTest({
        status: "fail",
        detail: error instanceof Error ? error.message : "Network request failed",
      });
    }
  };

  const testColor =
    test.status === "ok" ? color.green : test.status === "fail" ? color.red : color.ink600;

  return (
    <section aria-labelledby="account-connection" style={{ display: "grid", gap: 8 }}>
      <h3 id="account-connection" style={typeScale.eyebrow}>
        Connection
      </h3>
      <p style={{ margin: 0, fontSize: 12, color: color.ink600 }}>
        Server:{" "}
        <code style={{ fontFamily: font.mono, color: color.ink900 }}>
          {savedBase.length > 0 ? savedBase : `same origin · ${sameOrigin}`}
        </code>
      </p>
      <Label htmlFor="account-bff-origin">BFF origin</Label>
      <Input
        id="account-bff-origin"
        type="url"
        inputMode="url"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        value={draft}
        placeholder="http://10.0.2.2:4001"
        onChange={(event) => setDraft(event.target.value)}
      />
      <div style={{ display: "flex", gap: 8 }}>
        <Button variant="secondary" onClick={applyServer} style={{ flex: 1 }}>
          Apply &amp; reload
        </Button>
        <Button
          variant="secondary"
          onClick={() => void testConnection()}
          disabled={test.status === "testing"}
          style={{ flex: 1 }}
        >
          {test.status === "testing" ? "Testing…" : "Test connection"}
        </Button>
      </div>
      {test.status !== "idle" ? (
        <p role="status" style={{ margin: 0, fontSize: 12, color: testColor }}>
          {test.status === "ok" ? "Reachable · " : test.status === "fail" ? "Failed · " : ""}
          {test.detail}
        </p>
      ) : null}
    </section>
  );
}

function ProfileSecurity({ account }: { account: Account }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(account.displayName);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [profileStatus, setProfileStatus] = useState<string | null>(null);
  const [passwordStatus, setPasswordStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState<"profile" | "password" | null>(null);

  const saveProfile = async (): Promise<void> => {
    setBusy("profile");
    setProfileStatus(null);
    try {
      const next = await updateProfile(name.trim());
      queryClient.setQueryData(shellQueryKeys.me, next);
      setProfileStatus("Profile saved.");
    } catch (error) {
      setProfileStatus(error instanceof Error ? error.message : "Could not save the profile.");
    } finally {
      setBusy(null);
    }
  };

  const savePassword = async (): Promise<void> => {
    setBusy("password");
    setPasswordStatus(null);
    try {
      await changePassword({ currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setPasswordStatus("Password changed.");
    } catch (error) {
      setPasswordStatus(error instanceof Error ? error.message : "Could not change the password.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <details style={{ borderTop: "1px solid var(--hd-line-soft)", paddingTop: 10 }}>
      <summary
        style={{
          cursor: "pointer",
          fontSize: 11,
          fontWeight: 700,
          letterSpacing: "0.12em",
          textTransform: "uppercase",
          color: color.ink600,
          minHeight: 44,
          display: "flex",
          alignItems: "center",
        }}
      >
        Profile &amp; security
      </summary>
      <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
        <Label htmlFor="profile-name">Display name</Label>
        <Input
          id="profile-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <Button
          variant="secondary"
          disabled={busy !== null || name.trim().length < 2}
          onClick={() => void saveProfile()}
        >
          {busy === "profile" ? "Saving…" : "Save profile"}
        </Button>
        {profileStatus ? (
          <p role="status" style={{ margin: 0, fontSize: 12, color: color.ink600 }}>
            {profileStatus}
          </p>
        ) : null}

        <Label htmlFor="profile-current-password">Current password</Label>
        <Input
          id="profile-current-password"
          type="password"
          autoComplete="current-password"
          value={currentPassword}
          onChange={(event) => setCurrentPassword(event.target.value)}
        />
        <Label htmlFor="profile-new-password">New password</Label>
        <Input
          id="profile-new-password"
          type="password"
          autoComplete="new-password"
          value={newPassword}
          onChange={(event) => setNewPassword(event.target.value)}
        />
        <Button
          variant="secondary"
          disabled={busy !== null || currentPassword.length === 0 || newPassword.length < 8}
          onClick={() => void savePassword()}
        >
          {busy === "password" ? "Changing…" : "Change password"}
        </Button>
        {passwordStatus ? (
          <p role="status" style={{ margin: 0, fontSize: 12, color: color.ink600 }}>
            {passwordStatus}
          </p>
        ) : null}
      </div>
    </details>
  );
}

function PropertyRow({
  property,
  active,
  disabled,
  onSelect,
}: {
  property: Property;
  active: boolean;
  disabled: boolean;
  onSelect: () => void;
}) {
  const offer = offerBadgeLabel(property);
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onSelect}
      aria-pressed={active}
      style={{
        display: "grid",
        gap: 4,
        width: "100%",
        minHeight: 52,
        padding: "10px 12px",
        border: active ? "1px solid var(--hd-line)" : "1px solid var(--hd-line-soft)",
        borderRadius: 12,
        background: active ? "var(--hd-glass-strong)" : "transparent",
        color: color.ink900,
        textAlign: "left",
        fontFamily: font.body,
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.75 : 1,
      }}
    >
      <span
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
        }}
      >
        <span style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
          <Icon name={active ? "check" : "building"} size={15} />
          <span
            style={{
              fontSize: 14,
              fontWeight: active ? 700 : 600,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {property.name}
          </span>
        </span>
        <span
          className="hd-tabular"
          style={{ fontSize: 12, fontWeight: 700, color: color.goldBright, flexShrink: 0 }}
        >
          {coinsPerDollarLabel(property.effectiveCoinsPerDollar)}
        </span>
      </span>
      <span
        style={{
          display: "flex",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 6,
          fontSize: 11,
          color: color.ink400,
        }}
      >
        <span>{occupancyLabel(property.occupancyPct)} occupancy</span>
        {offer ? <Badge variant="orange">{offer}</Badge> : null}
      </span>
    </button>
  );
}

export function AccountSheet({
  open,
  onClose,
  account,
  properties,
  selectedPropertyId,
  canSwitchProperties,
  onSelectProperty,
  signingOut,
  signOutError,
  onSignOut,
}: {
  open: boolean;
  onClose: () => void;
  account: Account;
  properties: readonly Property[];
  selectedPropertyId: string | null;
  canSwitchProperties: boolean;
  onSelectProperty: (id: string) => void;
  signingOut: boolean;
  signOutError: string | null;
  onSignOut: () => void;
}) {
  const bridge = getNativeBridge();
  const connectionBridge =
    bridge !== null &&
    typeof bridge.getApiBase === "function" &&
    typeof bridge.setApiBase === "function"
      ? bridge
      : null;

  const sectionLabel = (id: string, text: string, trailing?: ReactNode) => (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
      <h3 id={id} style={typeScale.eyebrow}>
        {text}
      </h3>
      {trailing}
    </div>
  );

  return (
    <Sheet open={open} title="Account" onClose={onClose}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: 14,
          border: "1px solid var(--hd-line-soft)",
          borderRadius: 16,
          background: "var(--hd-glass)",
        }}
      >
        <div
          style={{
            width: 48,
            height: 48,
            display: "grid",
            placeItems: "center",
            borderRadius: 12,
            background: "linear-gradient(135deg, #FED7AA, #F97316 58%, #C2410C)",
            color: "#FFFFFF",
            fontFamily: font.display,
            fontSize: 20,
            fontWeight: 600,
            flexShrink: 0,
          }}
        >
          {account.displayName.slice(0, 1).toUpperCase()}
        </div>
        <div style={{ minWidth: 0 }}>
          <p style={{ margin: 0, fontFamily: font.display, fontSize: 18, fontWeight: 600 }}>
            {account.displayName}
          </p>
          <p
            style={{
              margin: "2px 0 0",
              fontSize: 12,
              color: color.ink600,
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {account.email}
          </p>
          <div style={{ marginTop: 6 }}>
            <Badge variant="orange">{ROLE_LABEL[account.role]}</Badge>
          </div>
        </div>
      </div>

      <section aria-labelledby="account-property" style={{ display: "grid", gap: 8 }}>
        {sectionLabel(
          "account-property",
          "Property",
          canSwitchProperties ? <Badge variant="quiet">Switchable</Badge> : <Badge variant="quiet">Pinned to your role</Badge>,
        )}
        <div style={{ display: "grid", gap: 6 }}>
          {properties.map((property) => (
            <PropertyRow
              key={property.id}
              property={property}
              active={property.id === selectedPropertyId}
              disabled={!canSwitchProperties}
              onSelect={() => onSelectProperty(property.id)}
            />
          ))}
        </div>
      </section>

      <section
        aria-labelledby="account-theme"
        style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}
      >
        <h3 id="account-theme" style={typeScale.eyebrow}>
          Appearance
        </h3>
        <ThemeToggle />
      </section>

      {connectionBridge ? <ConnectionSection bridge={connectionBridge} /> : null}

      <ProfileSecurity account={account} />

      <section style={{ display: "grid", gap: 8 }}>
        <Button
          variant="destructive"
          onClick={onSignOut}
          disabled={signingOut}
          style={{ width: "100%" }}
        >
          {signingOut ? "Signing out…" : "Sign out"}
        </Button>
        {signOutError ? (
          <p role="alert" style={{ margin: 0, fontSize: 12, color: color.red }}>
            {signOutError}
          </p>
        ) : null}
      </section>
    </Sheet>
  );
}
