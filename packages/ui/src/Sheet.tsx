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
 * Bottom sheet for detail and forms — now the `Dialog` primitive with a bottom
 * placement. Rendered inline (not a portal) so it works inside Module
 * Federation and the Capacitor WebView without extra roots.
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
      placement="bottom"
    >
      <DialogContent aria-labelledby={titleId}>
        <div aria-hidden="true" className="hd-ui-sheet-grabber" />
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
