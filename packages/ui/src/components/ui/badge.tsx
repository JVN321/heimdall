import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef } from "react";
import type { HTMLAttributes } from "react";

import { cn } from "../../lib/utils.js";

/**
 * Badge with `badgeVariants`. `success` and `orange` are first-class Heimdall
 * variants; `blue`/`red`/`green`/`yellow`/`quiet` keep the legacy `Pill` tones.
 */
export const badgeVariants = cva("hd-ui-badge", {
  variants: {
    variant: {
      default: "hd-ui-badge-default",
      secondary: "hd-ui-badge-secondary",
      outline: "hd-ui-badge-outline",
      destructive: "hd-ui-badge-destructive",
      success: "hd-ui-badge-success",
      orange: "hd-ui-badge-orange",
      blue: "hd-ui-badge-blue",
      red: "hd-ui-badge-red",
      green: "hd-ui-badge-green",
      yellow: "hd-ui-badge-yellow",
      quiet: "hd-ui-badge-quiet",
    },
  },
  defaultVariants: {
    variant: "default",
  },
});

export interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export const Badge = forwardRef<HTMLSpanElement, BadgeProps>(
  ({ className, variant, ...props }, ref) => (
    <span ref={ref} className={cn(badgeVariants({ variant }), className)} {...props} />
  ),
);
Badge.displayName = "Badge";
