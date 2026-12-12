import { useId } from "react";
import type { ReactNode } from "react";

import { Icon } from "./Icon.js";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./components/ui/dialog.js";

/**
 * Centered flat-surface modal for detail and forms — built on `Dialog`.
 * The scrim keeps a little glass; the panel itself is opaque for readability.
 * Rendered inline (not a portal) so it works inside Module Federation and the
 * Capacitor WebView without extra roots.
 */
export function Sheet({
  open,
  title,
  onClose,
  children,
  footer,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const titleId = useId();

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      placement="center"
    >
      <DialogContent aria-labelledby={titleId}>
        <DialogHeader>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              width: "100%",
            }}
          >
            <DialogTitle id={titleId}>{title}</DialogTitle>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="hd-ui-btn hd-ui-btn-ghost hd-ui-btn-size-icon"
              style={{ flexShrink: 0 }}
            >
              <Icon name="close" size={18} />
            </button>
          </div>
        </DialogHeader>
        <div style={{ display: "grid", gap: 16 }}>{children}</div>
        {footer ? <DialogFooter>{footer}</DialogFooter> : null}
      </DialogContent>
    </Dialog>
  );
}
