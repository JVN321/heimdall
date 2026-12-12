import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@resort/ui";

import { readOfflinePasses, type OfflinePass } from "../lib/offlinePasses.js";
import { cardStyle, eyebrowStyle, theme } from "../shell/theme.js";

const PANEL_ID = "offline-passes-panel";

/**
 * Read-only offline pass list. mfe-shows owns writing `resort.offlinePasses.v1`;
 * the shell only reads it so a dead-zone check-in still has the reservation id.
 * The panel is portalled out of the header because the header's backdrop-filter
 * would otherwise become the containing block for `position: fixed`.
 */
export function OfflinePasses() {
  const [open, setOpen] = useState(false);
  const [offline, setOffline] = useState(false);
  const [passes, setPasses] = useState<OfflinePass[]>([]);

  useEffect(() => {
    const refresh = () => {
      setPasses(readOfflinePasses());
      setOffline(!navigator.onLine);
    };
    const handleOffline = () => {
      refresh();
      setOpen(true);
    };

    refresh();
    // Booting offline should surface the pass wallet without a click.
    if (!navigator.onLine) setOpen(true);

    window.addEventListener("online", refresh);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const toggle = () => {
    setPasses(readOfflinePasses());
    setOffline(!navigator.onLine);
    setOpen((current) => !current);
  };

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={PANEL_ID}
        style={{ padding: "8px 14px", fontSize: 13, borderColor: theme.borderStrong }}
      >
        Passes{passes.length > 0 ? ` · ${passes.length}` : ""}
      </Button>

      {open
        ? createPortal(
            <div
              role="presentation"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) setOpen(false);
              }}
              style={{
                position: "fixed",
                inset: 0,
                zIndex: 60,
                display: "flex",
                justifyContent: "flex-end",
                background: "rgba(0, 0, 0, 0.58)",
              }}
            >
              <aside
                id={PANEL_ID}
                role="dialog"
                aria-modal="true"
                aria-labelledby="offline-passes-heading"
                style={{
                  width: "min(390px, 100%)",
                  height: "100%",
                  boxSizing: "border-box",
                  overflowY: "auto",
                  padding: "24px 22px 32px",
                  background: theme.surface,
                  borderLeft: `1px solid ${theme.border}`,
                  boxShadow: "-24px 0 60px rgba(0, 0, 0, 0.45)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 16,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    justifyContent: "space-between",
                    gap: 12,
                  }}
                >
                  <div>
                    <p style={eyebrowStyle}>Saved passes</p>
                    <h2
                      id="offline-passes-heading"
                      style={{ margin: "6px 0 0", fontSize: 21, letterSpacing: -0.3 }}
                    >
                      Offline access
                    </h2>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    autoFocus
                    onClick={() => setOpen(false)}
                    style={{ padding: "6px 11px", fontSize: 12, borderColor: theme.borderStrong }}
                  >
                    Close
                  </Button>
                </div>

                <p
                  role="status"
                  style={{
                    margin: 0,
                    fontSize: 12.5,
                    lineHeight: 1.55,
                    color: offline ? theme.goldBright : theme.muted,
                  }}
                >
                  {offline
                    ? "You are offline — showing passes stored on this device."
                    : "Passes are stored on this device and stay readable without a connection."}
                </p>

                {passes.length === 0 ? (
                  <div
                    style={{
                      ...cardStyle,
                      padding: 16,
                      borderStyle: "dashed",
                      color: theme.muted,
                      fontSize: 13,
                      lineHeight: 1.55,
                    }}
                  >
                    No saved passes yet. Book a show while online and its QR pass is kept here for
                    offline check-in.
                  </div>
                ) : (
                  <ul
                    style={{
                      listStyle: "none",
                      margin: 0,
                      padding: 0,
                      display: "flex",
                      flexDirection: "column",
                      gap: 10,
                    }}
                  >
                    {passes.map((pass, index) => (
                      <li
                        key={`${pass.reservationId}-${index}`}
                        style={{ ...cardStyle, padding: "12px 14px" }}
                      >
                        <p style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{pass.title}</p>
                        <p style={{ margin: "4px 0 0", fontSize: 12, color: theme.muted }}>
                          {pass.property}
                        </p>
                        <p
                          style={{
                            margin: "6px 0 0",
                            fontSize: 11,
                            letterSpacing: 0.8,
                            color: theme.faint,
                            fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                          }}
                        >
                          {pass.reservationId}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}

                <p style={{ margin: "auto 0 0", fontSize: 11, color: theme.faint }}>
                  {passes.length === 0
                    ? "0 passes stored"
                    : `${passes.length} ${passes.length === 1 ? "pass" : "passes"} stored`}
                </p>
              </aside>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
