import { forwardRef, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import type { HTMLAttributes, ReactNode } from "react";

import { cn } from "../../lib/utils.js";

export interface DialogProps extends HTMLAttributes<HTMLDivElement> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** `bottom` docks the panel to the viewport edge (legacy `Sheet` shape). */
  placement?: "center" | "bottom";
  children: ReactNode;
}

/**
 * Modal/sheet. Rendered through a portal onto `document.body` so a card's
 * `transform` can never become the containing block for the fixed overlay
 * (the limits sheet lives inside a card). Falls back to an inline render when
 * there is no DOM (SSR/tests). The scrim is the only blurred surface left.
 */
export function Dialog({
  open,
  onOpenChange,
  placement = "center",
  className,
  children,
  ...props
}: DialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === "Escape") onOpenChange(false);
    };
    window.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onOpenChange]);

  if (!open) return null;

  const dialog = (
    <div
      className={cn("hd-ui-dialog", placement === "bottom" && "hd-ui-dialog-bottom", className)}
      {...props}
    >
      <button
        type="button"
        aria-label="Close dialog"
        onClick={() => onOpenChange(false)}
        className="hd-ui-dialog-scrim"
      />
      {children}
    </div>
  );

  return typeof document === "undefined" ? dialog : createPortal(dialog, document.body);
}

export const DialogContent = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => {
    const innerRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
      innerRef.current?.focus();
    }, []);

    return (
      <div
        ref={(node) => {
          innerRef.current = node;
          if (typeof ref === "function") ref(node);
          else if (ref) ref.current = node;
        }}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        className={cn("hd-ui-dialog-content", className)}
        {...props}
      />
    );
  },
);
DialogContent.displayName = "DialogContent";

export function DialogHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("hd-ui-dialog-header", className)} {...props} />;
}

export function DialogTitle({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return <h2 className={cn("hd-ui-dialog-title", className)} {...props} />;
}

export function DialogDescription({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn("hd-ui-dialog-desc", className)} {...props} />;
}

export function DialogFooter({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("hd-ui-dialog-footer", className)} {...props} />;
}
