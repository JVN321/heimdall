import type { ButtonHTMLAttributes, ReactNode } from "react";

import { Button as UiButton } from "./components/ui/button.js";

/**
 * Legacy Button — delegates 100% to the shadcn `Button` primitive while
 * preserving the old prop signature (`variant="primary" | "ghost" | "danger" |
 * "quiet"`, `size="md" | "sm"`). New code should use `components/ui/button`.
 */
type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ghost" | "danger" | "quiet";
  size?: "md" | "sm";
  children: ReactNode;
};

export function Button({ variant = "primary", size = "md", type, ...rest }: ButtonProps) {
  return <UiButton variant={variant} size={size} type={type} {...rest} />;
}
