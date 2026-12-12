import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef } from "react";
import type { ButtonHTMLAttributes } from "react";

import { cn } from "../../lib/utils.js";

/**
 * shadcn/ui-style Button backed by `.hd-ui-*` classes from `themeCss`, so it
 * renders identically in the shell and every MF2 remote without Tailwind.
 */
export const buttonVariants = cva("hd-ui-btn", {
  variants: {
    variant: {
      default: "hd-ui-btn-default",
      primary: "hd-ui-btn-primary",
      secondary: "hd-ui-btn-secondary",
      outline: "hd-ui-btn-outline",
      ghost: "hd-ui-btn-ghost",
      destructive: "hd-ui-btn-destructive",
      danger: "hd-ui-btn-danger",
      quiet: "hd-ui-btn-quiet",
      link: "hd-ui-btn-link",
    },
    size: {
      default: "hd-ui-btn-size-md",
      md: "hd-ui-btn-size-md",
      sm: "hd-ui-btn-size-sm",
      lg: "hd-ui-btn-size-lg",
      icon: "hd-ui-btn-size-icon",
    },
  },
  defaultVariants: {
    variant: "default",
    size: "default",
  },
});

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = "button", ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  ),
);
Button.displayName = "Button";
