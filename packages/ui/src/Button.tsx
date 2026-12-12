import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from "react";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ghost" | "danger";
  children: ReactNode;
};

const base: CSSProperties = {
  border: "none",
  borderRadius: 8,
  padding: "0.6rem 1.1rem",
  fontWeight: 600,
  cursor: "pointer",
};

const variants: Record<NonNullable<ButtonProps["variant"]>, CSSProperties> = {
  primary: { background: "#b8860b", color: "#0b0b0b" },
  ghost: { background: "transparent", color: "inherit", border: "1px solid currentColor" },
  danger: { background: "#b3261e", color: "#fff" },
};

export function Button({ variant = "primary", style, disabled, children, ...rest }: ButtonProps) {
  return (
    <button
      {...rest}
      disabled={disabled}
      style={{
        ...base,
        ...variants[variant],
        ...(disabled ? { cursor: "not-allowed", opacity: 0.6 } : null),
        ...style,
      }}
    >
      {children}
    </button>
  );
}
