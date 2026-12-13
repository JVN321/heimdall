import { useEffect, useState, type ReactNode } from "react";

import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Label,
  ShadcnButton as Button,
  color,
  font,
  typeScale,
  type CardTone,
} from "@resort/ui";

/** Formatting shared by every admin surface so a number reads the same everywhere. */

const LOCALE = "en-IN";

const pointsFormat = new Intl.NumberFormat(LOCALE);
const moneyFormat = new Intl.NumberFormat(LOCALE, {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});
const ratioFormat = new Intl.NumberFormat(LOCALE, {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function pointsLabel(value: number): string {
  return pointsFormat.format(value);
}

export function moneyLabel(cents: number): string {
  return moneyFormat.format(cents / 100);
}

export function ratioLabel(value: number): string {
  return ratioFormat.format(value);
}

export function coinsPerDollarLabel(value: number): string {
  const unit = value === 1 ? "coin" : "coins";
  return `${ratioLabel(value)} ${unit} / ₹1`;
}

export function occupancyLabel(value: number | null): string {
  return value === null ? "—" : `${ratioLabel(value)}%`;
}

/**
 * The orange offer badge: `2× · Gold Rush` when a boost and a headline exist,
 * `2× · Boost` for a bare multiplier, the headline alone for a 1× promo.
 */
export function offerBadgeLabel(property: {
  boostMultiplier: number;
  offerTitle: string | null;
}): string | null {
  const multiplier =
    property.boostMultiplier > 1 ? `${ratioLabel(property.boostMultiplier)}×` : null;
  const title = property.offerTitle?.trim() ? property.offerTitle.trim() : null;
  if (!multiplier && !title) return null;
  if (multiplier && title) return `${multiplier} · ${title}`;
  if (multiplier) return `${multiplier} · Boost`;
  return title;
}

/** `2× boost` for a live multiplier, `Base rate` when the property has none. */
export function boostLabel(boostMultiplier: number): string {
  return boostMultiplier > 1 ? `${ratioLabel(boostMultiplier)}× boost` : "Base rate";
}

/** `10 base × 1.5` — the earn maths every effective rate is derived from. */
export function rateMathLabel(property: {
  baseCoinsPerDollar: number;
  boostMultiplier: number;
}): string {
  return property.boostMultiplier > 1
    ? `${ratioLabel(property.baseCoinsPerDollar)} base × ${ratioLabel(property.boostMultiplier)}`
    : `${ratioLabel(property.baseCoinsPerDollar)} base`;
}

export function whenLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function timeLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

/** `<input type="datetime-local">` value for an ISO instant, in local time. */
export function toDateTimeLocal(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (part: number): string => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "flex-end",
        justifyContent: "space-between",
        gap: 8,
      }}
    >
      <div style={{ display: "grid", gap: 2, minWidth: 0 }}>
        <p style={typeScale.eyebrow}>{eyebrow}</p>
        <h1 style={{ ...typeScale.screenTitle, fontSize: "clamp(20px, 5.2vw, 26px)" }}>{title}</h1>
        {description ? (
          <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.4, color: color.ink600 }}>
            {description}
          </p>
        ) : null}
      </div>
      {actions ? <div className="hd-actions">{actions}</div> : null}
    </header>
  );
}

/** One KPI tile: label, big number, optional sub-line and badge. */
export function Kpi({
  label,
  value,
  hint,
  badge,
  wide = false,
}: {
  label: string;
  value: string;
  hint?: string;
  badge?: ReactNode;
  wide?: boolean;
}) {
  return (
    <div
      style={{
        ...(wide ? { gridColumn: "1 / -1" } : {}),
      }}
    >
      <div
        style={
          wide
            ? {
                display: "flex",
                alignItems: "baseline",
                gap: 12,
                flexWrap: "wrap",
                padding: "9px 14px",
              }
            : { display: "grid", gap: 3, padding: "10px 2px" }
        }
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
          <p
            style={{
              margin: 0,
              fontSize: 9.5,
              fontWeight: 700,
              letterSpacing: "0.12em",
              textTransform: "uppercase",
              color: color.ink400,
            }}
          >
            {label}
          </p>
          {badge}
        </div>
        <p
          className="hd-tabular"
          style={{
            margin: 0,
            fontFamily: font.display,
            fontSize: wide ? 19 : "clamp(19px, 5vw, 25px)",
            fontWeight: 600,
            letterSpacing: "-0.03em",
            lineHeight: 1.1,
            color: color.ink900,
          }}
        >
          {value}
        </p>
        {hint ? <p style={{ margin: 0, fontSize: 11, color: color.ink400 }}>{hint}</p> : null}
      </div>
    </div>
  );
}

export function PanelMessage({
  tone = "default",
  title,
  detail,
  action,
}: {
  tone?: "default" | "danger" | "success";
  title: string;
  detail?: string;
  action?: ReactNode;
}) {
  const badge =
    tone === "danger" ? (
      <Badge variant="red">Error</Badge>
    ) : tone === "success" ? (
      <Badge variant="success">Saved</Badge>
    ) : null;

  const edge =
    tone === "danger" ? color.red : tone === "success" ? color.green : color.lineSoft;
  return (
    <Alert
      style={{
        border: "none",
        borderLeft: `2px solid ${edge}`,
        borderRadius: 0,
        background: "transparent",
        padding: "4px 0 4px 12px",
      }}
    >
      <div style={{ display: "grid", gap: 4, flex: 1 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <AlertTitle>{title}</AlertTitle>
          {badge}
        </div>
        {detail ? <AlertDescription>{detail}</AlertDescription> : null}
      </div>
      {action}
    </Alert>
  );
}

export function EmptyRow({ children }: { children: ReactNode }) {
  return (
    <p style={{ margin: 0, padding: "10px 2px", fontSize: 13, color: color.ink400 }}>{children}</p>
  );
}

/** A titled flat section: the one container every admin surface is built from. */
export function SectionCard({
  title,
  description,
  actions,
  children,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  tone?: CardTone;
  children: ReactNode;
}) {
  return (
    <section
      style={{
        padding: "18px 0",
        display: "grid",
        gap: 12,
        minWidth: 0,
      }}
    >
      <div
        style={{
          display: "grid",
          gap: 6,
          paddingBottom: 12,
          borderBottom: "1px solid var(--hd-hairline)",
        }}
      >
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
          }}
        >
          <h3
            style={{
              margin: 0,
              fontFamily: font.display,
              fontSize: 18,
              fontWeight: 600,
              lineHeight: 1.2,
              letterSpacing: "-0.01em",
              color: color.ink900,
            }}
          >
            {title}
          </h3>
          {actions ? <div className="hd-actions">{actions}</div> : null}
        </div>
        {description ? (
          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.45, color: color.ink600 }}>
            {description}
          </p>
        ) : null}
      </div>
      <div style={{ display: "grid", gap: 12, minWidth: 0 }}>{children}</div>
    </section>
  );
}

/** Label + control, with an optional hint and error line under the field. */
export function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <div style={{ display: "grid", gap: 5 }}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint ? (
        <span style={{ fontSize: 11.5, lineHeight: 1.35, color: color.ink400 }}>{hint}</span>
      ) : null}
      {error ? (
        <span role="alert" style={{ fontSize: 11.5, lineHeight: 1.35, color: color.red }}>
          {error}
        </span>
      ) : null}
    </div>
  );
}

/**
 * Two-step destructive action: the first press arms it, the second commits.
 * The armed state expires so a stray tap can never delete something later.
 */
export function ConfirmAction({
  label = "Delete",
  confirmLabel = "Confirm delete",
  onConfirm,
  disabled = false,
  busy = false,
}: {
  label?: string;
  confirmLabel?: string;
  onConfirm: () => void;
  disabled?: boolean;
  busy?: boolean;
}) {
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const timer = window.setTimeout(() => setArmed(false), 6_000);
    return () => window.clearTimeout(timer);
  }, [armed]);

  return (
    <Button
      variant="destructive"
      size="sm"
      disabled={disabled || busy}
      aria-live="polite"
      onClick={() => {
        if (armed) {
          setArmed(false);
          onConfirm();
          return;
        }
        setArmed(true);
      }}
    >
      {busy ? "Working…" : armed ? confirmLabel : label}
    </Button>
  );
}

/** `reservation.checked_in` → `Reservation checked in`. */
export function humanizeEventType(eventType: string): string {
  const words = eventType.replace(/[._-]+/g, " ").trim();
  if (words.length === 0) return eventType;
  return words.slice(0, 1).toUpperCase() + words.slice(1);
}
