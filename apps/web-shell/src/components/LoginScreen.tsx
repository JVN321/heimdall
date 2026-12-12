import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  BrandMark,
  Button,
  Icon,
  Pill,
  ThemeToggle,
  Wordmark,
  color,
  font,
  shadow,
} from "@resort/ui";
import type { IconName } from "@resort/ui";

import {
  DEMO_PASSWORD,
  demoAccounts,
  login,
  shellQueryKeys,
  signUp,
  type Account,
} from "../lib/auth.js";
import { describeError } from "../lib/graphql.js";
import { fieldLabelStyle, inputStyle } from "../shell/theme.js";

type Mode = "signin" | "signup";

type FieldErrors = {
  displayName?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
};

/** Deliberately loose: the server owns the real rule, this only catches typos. */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const DEMO_ICON: Record<string, IconName> = {
  Guest: "user",
  Staff: "scan",
  Property: "sliders",
  Group: "shield",
};

/**
 * The poster is the landing art on sign-in. Sign-up needs the room for four
 * fields, so it keeps only the wordmark — still the page's h1, just compact.
 */
function Poster({ compact }: { compact: boolean }) {
  if (compact) {
    return (
      <section
        aria-labelledby="login-brand"
        style={{
          position: "relative",
          overflow: "hidden",
          background: color.paper1,
          border: `2px solid ${color.line}`,
          boxShadow: shadow.raised,
          padding: "10px 14px",
          display: "flex",
          alignItems: "center",
          gap: 10,
        }}
      >
        <h1
          id="login-brand"
          style={{
            position: "absolute",
            width: 1,
            height: 1,
            overflow: "hidden",
            clip: "rect(0 0 0 0)",
            whiteSpace: "nowrap",
          }}
        >
          Heimdall — the watchman for your points.
        </h1>
        <BrandMark size={30} />
        <Wordmark size={18} />
        <span
          aria-hidden="true"
          style={{
            marginLeft: "auto",
            fontSize: 9.5,
            fontWeight: 700,
            letterSpacing: "0.16em",
            textTransform: "uppercase",
            color: color.ink400,
          }}
        >
          Aurelia Resorts
        </span>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="login-brand"
      style={{
        position: "relative",
        overflow: "hidden",
        background: color.paper1,
        border: `2px solid ${color.line}`,
        boxShadow: shadow.raised,
        padding: "20px 18px",
        minHeight: 170,
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        gap: 12,
      }}
    >
      {/* Bauhaus poster: circle, square, triangle. Decorative only. */}
      <div aria-hidden="true" style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
        <div
          style={{
            position: "absolute",
            right: -46,
            top: -48,
            width: 132,
            height: 132,
            borderRadius: 999,
            background: color.red,
          }}
        />
        <div
          style={{
            position: "absolute",
            right: -26,
            bottom: 66,
            width: 62,
            height: 62,
            background: color.blue,
            transform: "rotate(-8deg)",
          }}
        />
        <div
          style={{
            position: "absolute",
            right: -18,
            bottom: -14,
            width: 0,
            height: 0,
            borderLeft: "38px solid transparent",
            borderRight: "38px solid transparent",
            borderBottom: `46px solid ${color.yellow}`,
          }}
        />
      </div>

      <div style={{ position: "relative", display: "grid", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <BrandMark size={38} />
          <Wordmark size={20} />
        </div>
        <div>
          <p style={{ margin: 0, fontSize: 10, fontWeight: 700, letterSpacing: "0.16em", textTransform: "uppercase", color: color.ink600 }}>
            Aurelia Resorts
          </p>
          <h1
            id="login-brand"
            style={{
              margin: "6px 0 0",
              fontFamily: font.display,
              fontSize: "clamp(26px, 7vw, 38px)",
              lineHeight: 0.98,
              letterSpacing: "-0.03em",
              fontWeight: 700,
              maxWidth: 300,
            }}
          >
            The watchman for your points.
          </h1>
        </div>
      </div>

      <p
        style={{
          position: "relative",
          margin: 0,
          maxWidth: 250,
          fontSize: 12.5,
          lineHeight: 1.5,
          color: color.ink600,
        }}
      >
        Points, bookings and one group-wide play limit — in one calm place.
      </p>
    </section>
  );
}

/**
 * One labelled sign-up field. The input sits inside the `<label>` so the same
 * text that reads aboves the control is also its accessible name.
 */
function SignupField({
  id,
  label,
  hint,
  type,
  autoComplete,
  value,
  onChange,
  error,
  placeholder,
}: {
  id: string;
  label: string;
  hint?: string;
  type: string;
  autoComplete: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  placeholder: string;
}) {
  const errorId = `${id}-error`;
  return (
    <label htmlFor={id} style={{ display: "grid", gap: 5 }}>
      <span style={{ ...fieldLabelStyle, marginBottom: 0 }}>
        {label}
        {hint ? (
          <span style={{ textTransform: "none", letterSpacing: 0, fontWeight: 500, color: color.ink400 }}>
            {" "}
            · {hint}
          </span>
        ) : null}
      </span>
      <input
        id={id}
        type={type}
        autoComplete={autoComplete}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        style={error ? { ...inputStyle, borderColor: color.red } : inputStyle}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
      />
      {error ? (
        <span id={errorId} role="alert" style={{ fontSize: 12, lineHeight: 1.35, color: color.red }}>
          {error}
        </span>
      ) : null}
    </label>
  );
}

export function LoginScreen() {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const isSignup = mode === "signup";

  const loginMutation = useMutation({
    mutationFn: login,
    onSuccess: (account) => {
      // Feed the boot query directly so the shell swaps in without a flash,
      // then revalidate against the cookie the BFF just set.
      queryClient.setQueryData<Account | null>(shellQueryKeys.me, account);
      void queryClient.invalidateQueries({ queryKey: shellQueryKeys.me });
    },
    onError: (error) => setFormError(describeError(error)),
  });

  const signUpMutation = useMutation({
    mutationFn: signUp,
    onSuccess: (account) => {
      // Sign-up sets the session cookie server-side; seed `me` exactly like login.
      queryClient.setQueryData<Account | null>(shellQueryKeys.me, account);
      void queryClient.invalidateQueries({ queryKey: shellQueryKeys.me });
    },
    onError: (error) => setFormError(describeError(error)),
  });

  const clearFeedback = () => {
    setFormError(null);
    setFieldErrors({});
  };

  const submitLogin = (nextEmail: string, nextPassword: string) => {
    setFormError(null);
    loginMutation.mutate({ email: nextEmail.trim(), password: nextPassword });
  };

  const useDemoAccount = (demoEmail: string) => {
    clearFeedback();
    setEmail(demoEmail);
    setPassword(DEMO_PASSWORD);
    submitLogin(demoEmail, DEMO_PASSWORD);
  };

  const handleLogin = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!email.trim() || !password) {
      setFormError("Enter your email and password to continue.");
      return;
    }
    submitLogin(email, password);
  };

  const handleSignUp = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    const nextErrors: FieldErrors = {};
    const name = displayName.trim();
    const mail = email.trim();

    if (name.length < 2) nextErrors.displayName = "Enter your full name.";
    if (!mail) nextErrors.email = "Enter your email address.";
    else if (!EMAIL_PATTERN.test(mail)) nextErrors.email = "Enter a valid email address.";
    if (password.length < 8) nextErrors.password = "Use at least 8 characters.";
    if (confirmPassword !== password) nextErrors.confirmPassword = "Passwords do not match.";

    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    signUpMutation.mutate({ email: mail, password, displayName: name });
  };

  const openSignup = () => {
    clearFeedback();
    setPassword("");
    setConfirmPassword("");
    setMode("signup");
  };

  const openSignin = () => {
    clearFeedback();
    setPassword("");
    setConfirmPassword("");
    setDisplayName("");
    setMode("signin");
  };

  const pending = loginMutation.isPending || signUpMutation.isPending;

  return (
    <div
      style={{
        minHeight: "100dvh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: isSignup ? "10px 16px 14px" : "12px 16px 20px",
        background: color.paper0,
        color: color.ink900,
      }}
    >
      <div style={{ width: "100%", maxWidth: 980, display: "grid", gap: isSignup ? 10 : 14 }}>
        <div
          style={{
            display: "grid",
            gap: 16,
            gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 380px), 1fr))",
            alignItems: "stretch",
          }}
        >
          <Poster compact={isSignup} />

          <section
            aria-labelledby="login-form-title"
            style={{
              border: `2px solid ${color.line}`,
              background: color.paper2,
              boxShadow: shadow.raised,
              padding: isSignup ? 16 : 18,
              display: "flex",
              flexDirection: "column",
              gap: isSignup ? 10 : 12,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "flex-start",
                justifyContent: "space-between",
                gap: 10,
              }}
            >
              <div>
                <p style={{ margin: 0, fontSize: 10, fontWeight: 700, letterSpacing: "0.16em", textTransform: "uppercase", color: color.ink400 }}>
                  {isSignup ? "New member" : "Member sign in"}
                </p>
                <h2
                  id="login-form-title"
                  style={{
                    margin: "5px 0 0",
                    fontFamily: font.display,
                    fontSize: 24,
                    letterSpacing: "-0.02em",
                    fontWeight: 700,
                  }}
                >
                  {isSignup ? "Create your account" : "Welcome back."}
                </h2>
              </div>
              <ThemeToggle compact />
            </div>

            <div role="group" aria-label="Demo accounts" style={{ display: "grid", gap: 6 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <p
                  style={{
                    margin: 0,
                    fontSize: 10,
                    fontWeight: 700,
                    letterSpacing: "0.14em",
                    textTransform: "uppercase",
                    color: color.ink400,
                  }}
                >
                  Demo accounts · tap to enter
                </p>
                <Pill tone="quiet">{DEMO_PASSWORD}</Pill>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                {demoAccounts.map((account) => (
                  <button
                    key={account.email}
                    type="button"
                    onClick={() => useDemoAccount(account.email)}
                    disabled={pending}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "flex-start",
                      justifyContent: "center",
                      gap: 1,
                      minHeight: 48,
                      padding: "5px 10px",
                      border: `2px solid ${color.line}`,
                      background: color.paper1,
                      color: color.ink900,
                      fontFamily: font.body,
                      textAlign: "left",
                      cursor: "pointer",
                      boxShadow: `2px 2px 0 ${color.line}`,
                      minWidth: 0,
                    }}
                  >
                    <span style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                      <Icon name={DEMO_ICON[account.label] ?? "user"} size={15} />
                      <span style={{ fontWeight: 700, fontSize: 13 }}>{account.label}</span>
                    </span>
                    <span
                      style={{
                        fontSize: 10.5,
                        lineHeight: 1.3,
                        color: color.ink600,
                        maxWidth: "100%",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {account.detail}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ flex: 1, height: 1, background: color.lineSoft }} />
              <span style={{ fontSize: 10, letterSpacing: "0.12em", color: color.ink400 }}>OR</span>
              <span style={{ flex: 1, height: 1, background: color.lineSoft }} />
            </div>

            {isSignup ? (
              <form onSubmit={handleSignUp} noValidate style={{ display: "grid", gap: 9 }}>
                <SignupField
                  id="signup-name"
                  label="Full name"
                  type="text"
                  autoComplete="name"
                  value={displayName}
                  onChange={setDisplayName}
                  error={fieldErrors.displayName}
                  placeholder="Ada Lovelace"
                />
                <SignupField
                  id="signup-email"
                  label="Email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={setEmail}
                  error={fieldErrors.email}
                  placeholder="you@resort.example"
                />
                <SignupField
                  id="signup-password"
                  label="Password"
                  hint="8+ characters"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={setPassword}
                  error={fieldErrors.password}
                  placeholder="••••••••"
                />
                <SignupField
                  id="signup-confirm"
                  label="Confirm password"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={setConfirmPassword}
                  error={fieldErrors.confirmPassword}
                  placeholder="••••••••"
                />
                {formError ? (
                  <p role="alert" style={{ margin: 0, fontSize: 12.5, color: color.red }}>
                    {formError}
                  </p>
                ) : null}
                <Button type="submit" disabled={signUpMutation.isPending} style={{ width: "100%", marginTop: 2 }}>
                  {signUpMutation.isPending ? "Creating account…" : "Create account"}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={signUpMutation.isPending}
                  onClick={openSignin}
                  style={{ width: "100%", boxShadow: "none" }}
                >
                  Back to sign in
                </Button>
              </form>
            ) : (
              <form onSubmit={handleLogin} style={{ display: "grid", gap: 10 }}>
                <label htmlFor="login-email" style={fieldLabelStyle}>
                  Email
                </label>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  style={inputStyle}
                  placeholder="you@resort.example"
                />
                <label htmlFor="login-password" style={fieldLabelStyle}>
                  Password
                </label>
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  style={inputStyle}
                  placeholder="••••••••"
                />
                {formError ? (
                  <p role="alert" style={{ margin: 0, fontSize: 12.5, color: color.red }}>
                    {formError}
                  </p>
                ) : null}
                <Button type="submit" disabled={loginMutation.isPending} style={{ width: "100%", marginTop: 2 }}>
                  {loginMutation.isPending ? "Signing in…" : "Sign in"}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={loginMutation.isPending}
                  onClick={openSignup}
                  style={{ width: "100%", boxShadow: "none" }}
                >
                  Create an account
                </Button>
              </form>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
