import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  AlertDescription,
  Badge,
  BrandMark,
  Card,
  CardContent,
  Icon,
  Input,
  Label,
  Separator,
  ShadcnButton as Button,
  ThemeToggle,
  Wordmark,
  border,
  color,
  font,
  radius,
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

type Mode = "signin" | "signup";

type FieldErrors = {
  displayName?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const DEMO_ICON: Record<string, IconName> = {
  Guest: "user",
  Staff: "scan",
  Property: "sliders",
  Group: "shield",
};

function EmberGlow() {
  return (
    <div aria-hidden="true" style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      <div
        style={{
          position: "absolute",
          right: -90,
          top: -110,
          width: 320,
          height: 320,
          borderRadius: radius.pill,
          background:
            "radial-gradient(circle, rgba(249, 115, 22, 0.24) 0%, rgba(154, 52, 18, 0.14) 38%, transparent 72%)",
          filter: "blur(8px)",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: -100,
          bottom: -140,
          width: 340,
          height: 340,
          borderRadius: radius.pill,
          background:
            "radial-gradient(circle, rgba(254, 215, 170, 0.16) 0%, rgba(249, 115, 22, 0.08) 36%, transparent 72%)",
          filter: "blur(16px)",
        }}
      />
    </div>
  );
}

function Poster({ compact }: { compact: boolean }) {
  if (compact) {
    return (
      <Card style={{ position: "relative", overflow: "hidden" }}>
        <EmberGlow />
        <CardContent
          style={{
            position: "relative",
            padding: "12px 16px",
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
            Heimdall — Aurelia Resorts
          </h1>
          <BrandMark size={30} />
          <Wordmark size={18} />
          <span
            aria-hidden="true"
            style={{
              marginLeft: "auto",
              fontSize: 10,
              fontWeight: 700,
              letterSpacing: "0.14em",
              textTransform: "uppercase",
              color: color.ink400,
            }}
          >
            Aurelia Resorts
          </span>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card
      aria-labelledby="login-brand"
      style={{
        position: "relative",
        overflow: "hidden",
        minHeight: 240,
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
      }}
    >
      <EmberGlow />
      <CardContent
        style={{
          position: "relative",
          flex: 1,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          gap: 20,
          padding: "26px 24px",
        }}
      >
        <div style={{ display: "grid", gap: 18 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
            <BrandMark size={40} />
            <Wordmark size={20} />
          </div>
          <div>
            <p
              style={{
                margin: 0,
                fontFamily: font.body,
                fontSize: 10,
                fontWeight: 700,
                letterSpacing: "0.16em",
                textTransform: "uppercase",
                color: color.yellow,
              }}
            >
              Aurelia Resorts
            </p>
            <h1
              id="login-brand"
              style={{
                margin: "8px 0 0",
                fontFamily: font.display,
                fontSize: "clamp(28px, 7.2vw, 44px)",
                lineHeight: 1.04,
                letterSpacing: "-0.035em",
                fontWeight: 600,
                fontStyle: "normal",
                color: color.ink900,
                maxWidth: 330,
              }}
            >
              Rewards, bookings and play limits.
            </h1>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <Badge variant="orange">Live rates</Badge>
          <Badge variant="secondary">Instant passes</Badge>
          <Badge variant="secondary">Group-wide limits</Badge>
        </div>
      </CardContent>
    </Card>
  );
}

function SignupField({
  id,
  label,
  type,
  autoComplete,
  value,
  onChange,
  error,
  placeholder,
}: {
  id: string;
  label: string;
  type: string;
  autoComplete: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  placeholder: string;
}) {
  const errorId = `${id}-error`;
  return (
    <div style={{ display: "grid", gap: 5 }}>
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type={type}
        autoComplete={autoComplete}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        style={error ? { borderColor: color.red } : undefined}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
      />
      {error ? (
        <span id={errorId} role="alert" style={{ fontSize: 12, lineHeight: 1.35, color: color.red }}>
          {error}
        </span>
      ) : null}
    </div>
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
  const [hoveredDemo, setHoveredDemo] = useState<string | null>(null);

  const isSignup = mode === "signup";

  const loginMutation = useMutation({
    mutationFn: login,
    onSuccess: (account) => {
      queryClient.setQueryData<Account | null>(shellQueryKeys.me, account);
      void queryClient.invalidateQueries({ queryKey: shellQueryKeys.me });
    },
    onError: (error) => setFormError(describeError(error)),
  });

  const signUpMutation = useMutation({
    mutationFn: signUp,
    onSuccess: (account) => {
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
        background: "transparent",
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

          <Card aria-labelledby="login-form-title">
            <CardContent
              style={{
                padding: isSignup ? 16 : 20,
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
                  <p
                    style={{
                      margin: 0,
                      fontSize: 10,
                      fontWeight: 700,
                      letterSpacing: "0.16em",
                      textTransform: "uppercase",
                      color: color.ink400,
                    }}
                  >
                    {isSignup ? "New member" : "Sign in"}
                  </p>
                  <h2
                    id="login-form-title"
                    style={{
                      margin: "5px 0 0",
                      fontFamily: font.display,
                      fontSize: 24,
                      letterSpacing: "-0.03em",
                      fontWeight: 600,
                      fontStyle: "normal",
                    }}
                  >
                    {isSignup ? "Create your account" : "Welcome back."}
                  </h2>
                </div>
                <ThemeToggle compact />
              </div>

              <div role="group" aria-label="Accounts" style={{ display: "grid", gap: 6 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 700,
                      letterSpacing: "0.14em",
                      textTransform: "uppercase",
                      color: color.ink400,
                    }}
                  >
                    Quick access
                  </span>
                  <Badge variant="secondary">{DEMO_PASSWORD}</Badge>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                  {demoAccounts.map((account) => {
                    const hovered = hoveredDemo === account.email;
                    return (
                      <button
                        key={account.email}
                        type="button"
                        onClick={() => useDemoAccount(account.email)}
                        onMouseEnter={() => setHoveredDemo(account.email)}
                        onMouseLeave={() => setHoveredDemo(null)}
                        disabled={pending}
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "flex-start",
                          justifyContent: "center",
                          gap: 1,
                          minHeight: 48,
                          padding: "6px 11px",
                          border: hovered ? border.structural : border.glass,
                          borderRadius: radius.soft,
                          background: hovered ? "var(--hd-glass-strong)" : "var(--hd-glass)",
                          color: color.ink900,
                          fontFamily: font.body,
                          textAlign: "left",
                          cursor: "pointer",
                          boxShadow: hovered ? shadow.pressed : shadow.none,
                          transition:
                            "border-color 160ms ease-out, background 160ms ease-out, box-shadow 160ms ease-out",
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
                    );
                  })}
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <Separator style={{ flex: 1 }} />
                <span style={{ fontSize: 10, letterSpacing: "0.12em", color: color.ink400 }}>OR</span>
                <Separator style={{ flex: 1 }} />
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
                    <Alert style={{ borderColor: color.red, background: color.redWash }}>
                      <AlertDescription>{formError}</AlertDescription>
                    </Alert>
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
                  <div style={{ display: "grid", gap: 5 }}>
                    <Label htmlFor="login-email">Email</Label>
                    <Input
                      id="login-email"
                      type="email"
                      autoComplete="username"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder="you@resort.example"
                    />
                  </div>
                  <div style={{ display: "grid", gap: 5 }}>
                    <Label htmlFor="login-password">Password</Label>
                    <Input
                      id="login-password"
                      type="password"
                      autoComplete="current-password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder="••••••••"
                    />
                  </div>
                  {formError ? (
                    <Alert style={{ borderColor: color.red, background: color.redWash }}>
                      <AlertDescription>{formError}</AlertDescription>
                    </Alert>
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
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
