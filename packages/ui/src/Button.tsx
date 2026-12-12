import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from "react";

import { color, font, shadow } from "./tokens.js";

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
  border: `2px solid ${color.line}`,
  borderRadius: 2,
  fontFamily: font.body,
  fontWeight: 700,
  fontSize: 14,
  lineHeight: 1,
  letterSpacing: "0.01em",
  cursor: "pointer",
  boxShadow: shadow.pressed,
  transition: "transform 120ms cubic-bezier(0.2, 0, 0, 1), box-shadow 120ms",
  textDecoration: "none",
  whiteSpace: "nowrap",
};

const variants: Record<NonNullable<ButtonProps["variant"]>, CSSProperties> = {
  primary: { background: color.blue, color: "#FFFFFF" },
  danger: { background: color.red, color: "#FFFFFF" },
  ghost: { background: color.paper2, color: color.ink900 },
  quiet: { background: "transparent", color: color.ink900, boxShadow: "none", borderColor: "transparent" },
};

const sizes: Record<NonNullable<ButtonProps["size"]>, CSSProperties> = {
  md: { minHeight: 48, padding: "0 18px" },
  sm: { minHeight: 44, padding: "0 12px", fontSize: 13 },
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
