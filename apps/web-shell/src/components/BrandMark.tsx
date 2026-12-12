import type { CSSProperties } from "react";

import { theme } from "../shell/theme.js";

/** Gold monogram used by the login card, boot screen and header. */
export function BrandMark({ size = 40 }: { size?: number }) {
  const style: CSSProperties = {
    width: size,
    height: size,
    flex: "none",
    display: "grid",
    placeItems: "center",
    borderRadius: size * 0.28,
    border: `1px solid ${theme.gold}`,
    background: `linear-gradient(145deg, rgba(184, 134, 11, 0.38), rgba(184, 134, 11, 0.05))`,
    color: theme.goldBright,
    fontWeight: 700,
    fontSize: size * 0.32,
    letterSpacing: 0.6,
    userSelect: "none",
  };

  return (
    <div aria-hidden="true" style={style}>
      RR
    </div>
  );
}
