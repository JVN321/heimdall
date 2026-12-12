import { useEffect, useId, useRef } from "react";
import type { ReactNode } from "react";

import { color, font, shadow } from "./tokens.js";
import { Icon } from "./Icon.js";

/**
 * Bottom sheet for detail and forms. Rendered inline (not a portal) so it works
 * inside Module Federation and inside the Capacitor WebView without extra roots.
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
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 60,
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "center",
      }}
    >
      <button
        type="button"
        aria-label="Close sheet"
        onClick={onClose}
        style={{
          position: "absolute",
          inset: 0,
          border: "none",
          padding: 0,
          background: "var(--hd-scrim)",
          backdropFilter: "blur(10px)",
          WebkitBackdropFilter: "blur(10px)",
          cursor: "pointer",
        }}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="hd-sheet-enter"
        style={{
          position: "relative",
          width: "100%",
          maxWidth: 560,
          maxHeight: "88vh",
          overflowY: "auto",
          boxSizing: "border-box",
          border: `1px solid ${color.line}`,
          borderBottom: "none",
          borderRadius: "24px 24px 0 0",
          background: "var(--hd-sheet-bg)",
          backdropFilter: "blur(28px) saturate(150%)",
          WebkitBackdropFilter: "blur(28px) saturate(150%)",
          boxShadow: shadow.raised,
          padding: "10px 18px 22px",
          color: color.ink900,
          outline: "none",
        }}
      >
        <div
          aria-hidden="true"
          style={{
            width: 44,
            height: 4,
            margin: "0 auto 12px",
            borderRadius: 999,
            background: color.lineSoft,
          }}
        />
        <header
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            marginBottom: 14,
          }}
        >
          <h2
            id={titleId}
            style={{
              margin: 0,
              fontFamily: font.display,
              fontSize: 20,
              letterSpacing: "-0.01em",
              fontWeight: 600,
            }}
          >
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: 48,
              height: 48,
              border: `1px solid ${color.lineSoft}`,
              borderRadius: 14,
              background: "var(--hd-glass)",
              color: color.ink900,
              cursor: "pointer",
              flexShrink: 0,
            }}
          >
            <Icon name="close" size={18} />
          </button>
        </header>
        <div style={{ display: "grid", gap: 16 }}>{children}</div>
        {footer ? <div style={{ marginTop: 18 }}>{footer}</div> : null}
      </div>
    </div>
  );
}
