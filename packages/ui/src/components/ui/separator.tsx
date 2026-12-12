import { forwardRef } from "react";
import type { HTMLAttributes } from "react";

import { cn } from "../../lib/utils.js";

export interface SeparatorProps extends HTMLAttributes<HTMLDivElement> {
  orientation?: "horizontal" | "vertical";
}

export const Separator = forwardRef<HTMLDivElement, SeparatorProps>(
  ({ className, orientation = "horizontal", ...props }, ref) => (
    <div
      ref={ref}
      role="separator"
      aria-orientation={orientation}
      className={cn("hd-ui-separator", orientation === "vertical" && "hd-ui-separator-vertical", className)}
      {...props}
    />
  ),
);
Separator.displayName = "Separator";
