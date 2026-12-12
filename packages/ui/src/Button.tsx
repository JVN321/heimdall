import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from "react";

import { color, font, palette, shadow } from "./tokens.js";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ghost" | "danger" | "quiet";
  size?: "md" | "sm";
  children: ReactNode;
};

const base: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 8,
  border: `1px solid ${color.lineSoft}`,
  borderRadius: 14,
  fontFamily: font.body,
  fontWeight: 650,
  fontSize: 14,
  lineHeight: 1,
  letterSpacing: "0.005em",
  cursor: "pointer",
  boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.07)",
  transition: "transform 140ms cubic-bezier(0.2, 0, 0, 1), box-shadow 140ms, background 140ms",
  textDecoration: "none",
  whiteSpace: "nowrap",
};

const variants: Record<NonNullable<ButtonProps["variant"]>, CSSProperties> = {
  primary: {
    background: `linear-gradient(135deg, ${palette.goldBright}, ${palette.gold} 54%, ${palette.goldDeep})`,
    color: "#14100A",
    borderColor: "rgba(255, 255, 255, 0.26)",
    fontWeight: 700,
    boxShadow: shadow.gold,
  },
  danger: {
    background: "rgba(224, 113, 107, 0.14)",
    color: color.red,
    borderColor: "rgba(224, 113, 107, 0.45)",
  },
  ghost: {
    background: "var(--hd-glass)",
    backdropFilter: "blur(16px) saturate(140%)",
    WebkitBackdropFilter: "blur(16px) saturate(140%)",
    color: color.ink900,
  },
  quiet: {
    background: "transparent",
    color: color.ink900,
    boxShadow: "none",
    borderColor: "transparent",
  },
};

const sizes: Record<NonNullable<ButtonProps["size"]>, CSSProperties> = {
  md: { minHeight: 48, padding: "0 20px" },
  sm: { minHeight: 44, padding: "0 14px", fontSize: 13 },
};

export function Button({
  variant = "primary",
  size = "md",
  style,
  disabled,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      disabled={disabled}
      style={{
        ...base,
        ...sizes[size],
        ...variants[variant],
        ...(disabled ? { cursor: "not-allowed", opacity: 0.45, boxShadow: "none" } : null),
        ...style,
      }}
    >
      {children}
    </button>
  );
}
