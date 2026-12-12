import { useMemo } from "react";

import { color, font } from "@resort/ui";

import { formatDateTime, shortId } from "../lib/format.js";
import type { OfflinePass } from "../lib/passes.js";
import { encodeQr } from "../lib/qr.js";

type PassMatrixProps = {
  pass: OfflinePass;
  size?: number;
  /** Off for compact list rows that print the title/id themselves. */
  caption?: boolean;
};

/**
 * Standards-compliant QR pass. The payload is the signed `hd1:` token issued by
 * the BFF; older cached passes without a token fall back to the reservation id
 * so the door can still type it.
 *
 * Modules stay ink-dark in both themes: an inverted QR fails on most phone
 * cameras, so the white quiet zone is a functional surface, not decoration.
 */
export function PassMatrix({ pass, size = 168, caption = true }: PassMatrixProps) {
  const payload = pass.passToken ?? pass.reservationId;
  const matrix = useMemo(() => encodeQr(payload), [payload]);
  const expired =
    pass.passExpiresAt != null && new Date(pass.passExpiresAt).getTime() < Date.now();

  return (
    <figure style={{ margin: 0, display: "grid", gap: 8, justifyItems: "center" }}>
      <svg
        viewBox={`0 0 ${matrix.size} ${matrix.size}`}
        width={size}
        height={size}
        role="img"
        aria-label={`QR pass for ${pass.title}, reservation ${pass.reservationId}`}
        shapeRendering="crispEdges"
        style={{
          background: "#FFFFFF",
          // The pass is a paper artifact: an ink border stays black in dark mode.
          border: "2px solid #14110D",
          padding: size >= 120 ? 16 : 10,
          boxSizing: "content-box",
          opacity: expired ? 0.45 : 1,
        }}
      >
        {matrix.cells.map((dark, index) =>
          dark ? (
            <rect
              key={index}
              x={index % matrix.size}
              y={Math.floor(index / matrix.size)}
              width={1}
              height={1}
              fill="#14110D"
            />
          ) : null,
        )}
      </svg>
      {caption ? (
        <figcaption style={{ display: "grid", gap: 3, justifyItems: "center", textAlign: "center" }}>
          <span style={{ fontFamily: font.display, fontSize: 14, fontWeight: 600, color: color.ink900 }}>
            {pass.title}
          </span>
          <code style={{ fontFamily: font.mono, fontSize: 10, color: color.ink600 }}>
            {shortId(pass.reservationId)}
          </code>
          <span style={{ fontSize: 10, color: expired ? color.red : color.ink400 }}>
            {expired
              ? "Pass expired — refresh in Bookings"
              : pass.passExpiresAt
                ? `Valid once · until ${formatDateTime(pass.passExpiresAt)}`
                : "Valid once · show at the door"}
          </span>
        </figcaption>
      ) : null}
    </figure>
  );
}
