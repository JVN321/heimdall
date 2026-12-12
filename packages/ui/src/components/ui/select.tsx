import { forwardRef } from "react";
import type { SelectHTMLAttributes } from "react";

import { cn } from "../../lib/utils.js";

export type SelectProps = SelectHTMLAttributes<HTMLSelectElement>;

/** Native select styled to match `Input` (chevron drawn in CSS, no icon dep). */
export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, ...props }, ref) => (
    <select ref={ref} className={cn("hd-ui-select", className)} {...props} />
  ),
);
Select.displayName = "Select";
