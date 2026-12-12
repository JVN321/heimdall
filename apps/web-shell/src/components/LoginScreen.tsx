import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@resort/ui";

import {
  DEMO_PASSWORD,
  demoAccounts,
  login,
  shellQueryKeys,
  type Account,
} from "../lib/auth.js";
import { describeError } from "../lib/graphql.js";
import { theme, eyebrowStyle, fieldLabelStyle, inputStyle } from "../shell/theme.js";
import { BrandMark } from "./BrandMark.js";

const benefits = [
  "Live points, tier progress and the property-tagged ledger",
  "Show, dining and cabana bookings with a boost preview",
  "Group-wide daily play limits and session reminders",
];

export function LoginScreen() {
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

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

  const submit = (nextEmail: string, nextPassword: string) => {
    setFormError(null);
    loginMutation.mutate({ email: nextEmail.trim(), password: nextPassword });
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!email.trim() || !password) {
      setFormError("Enter your email and password to continue.");
      return;
    }
    submit(email, password);
  };

  const useDemoAccount = (demoEmail: string) => {
    setEmail(demoEmail);
    setPassword(DEMO_PASSWORD);
    submit(demoEmail, DEMO_PASSWORD);
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: "32px 20px",
        background: `radial-gradient(circle at 18% 12%, rgba(184, 134, 11, 0.16), transparent 42%), radial-gradient(circle at 88% 92%, rgba(184, 134, 11, 0.07), transparent 48%), ${theme.bg}`,
        color: theme.text,
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 1040,
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 400px), 1fr))",
          border: `1px solid ${theme.border}`,
          borderRadius: 20,
          overflow: "hidden",
          background: theme.surface,
          boxShadow: "0 30px 80px rgba(0, 0, 0, 0.5)",
        }}
      >
        <section
          aria-labelledby="login-brand"
          style={{
            padding: "44px 38px",
            background:
              "linear-gradient(165deg, rgba(184, 134, 11, 0.16), rgba(11, 11, 11, 0.4) 55%), #101010",
            display: "flex",
            flexDirection: "column",
            gap: 26,
          }}
        >
          <BrandMark size={48} />
          <div>
            <p style={eyebrowStyle}>Aurelia Resorts</p>
            <h1
              id="login-brand"
              style={{
                margin: "10px 0 0",
                fontSize: 42,
                lineHeight: 1.04,
                letterSpacing: -1.2,
                fontWeight: 700,
              }}
            >
              Resort Rewards
            </h1>
            <p style={{ margin: "14px 0 0", maxWidth: 340, color: theme.muted, lineHeight: 1.6 }}>
              One account across Marina Bay, Riverbend and Summit Peaks — points, bookings and
              play limits stay in sync everywhere.
            </p>
          </div>
          <ul
            style={{
              listStyle: "none",
              margin: 0,
              padding: 0,
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            {benefits.map((benefit) => (
              <li
                key={benefit}
                style={{ display: "flex", gap: 10, color: theme.muted, fontSize: 13.5 }}
              >
                <span aria-hidden="true" style={{ color: theme.goldBright, fontWeight: 700 }}>
                  ◆
                </span>
                <span>{benefit}</span>
              </li>
            ))}
          </ul>
        </section>

        <section
          aria-labelledby="login-heading"
          style={{
            padding: "44px 38px",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            gap: 24,
          }}
        >
          <div>
            <p style={eyebrowStyle}>Sign in</p>
            <h2 id="login-heading" style={{ margin: "8px 0 0", fontSize: 26, letterSpacing: -0.4 }}>
              Welcome back
            </h2>
          </div>

          <form
            noValidate
            onSubmit={handleSubmit}
            aria-describedby="login-error"
            style={{ display: "flex", flexDirection: "column", gap: 4 }}
          >
            <label htmlFor="login-email" style={fieldLabelStyle}>
              Email
            </label>
            <input
              id="login-email"
              name="email"
              type="email"
              autoComplete="username"
              inputMode="email"
              placeholder="guest@demo.resort"
              value={email}
              disabled={loginMutation.isPending}
              onChange={(event) => setEmail(event.target.value)}
              style={inputStyle}
            />

            <label htmlFor="login-password" style={{ ...fieldLabelStyle, marginTop: 14 }}>
              Password
            </label>
            <input
              id="login-password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              disabled={loginMutation.isPending}
              onChange={(event) => setPassword(event.target.value)}
              style={inputStyle}
            />

            <div
              id="login-error"
              role="alert"
              aria-live="assertive"
              style={{ minHeight: 22, paddingTop: 8, fontSize: 13, color: theme.danger }}
            >
              {formError ?? ""}
            </div>

            <Button type="submit" disabled={loginMutation.isPending} style={{ width: "100%" }}>
              {loginMutation.isPending ? "Signing in…" : "Sign in"}
            </Button>
          </form>

          <div style={{ borderTop: `1px solid ${theme.border}`, paddingTop: 20 }}>
            <p style={{ ...eyebrowStyle, marginBottom: 12 }}>
              Demo accounts · password{" "}
              <span style={{ color: theme.goldBright, letterSpacing: 1 }}>{DEMO_PASSWORD}</span>
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {demoAccounts.map((account) => (
                <Button
                  key={account.email}
                  type="button"
                  variant="ghost"
                  disabled={loginMutation.isPending}
                  onClick={() => useDemoAccount(account.email)}
                  aria-label={`Sign in as ${account.label} (${account.email})`}
                  style={{
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                    padding: "10px 13px",
                    borderColor: theme.borderStrong,
                    textAlign: "left",
                    fontWeight: 500,
                  }}
                >
                  <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                    <span style={{ fontSize: 14, fontWeight: 600 }}>{account.label}</span>
                    <span style={{ fontSize: 12, color: theme.muted }}>
                      {account.email} · {account.detail}
                    </span>
                  </span>
                  <span aria-hidden="true" style={{ color: theme.goldBright, fontSize: 13 }}>
                    Use →
                  </span>
                </Button>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
