import { color, font } from "./tokens.js";

/**
 * "The Gate" — the Heimdall mark.
 *
 * Two uprights are the gateposts, the lintel joins them, and the orange eye is
 * the watchman. Crisp white + vibrant orange on dark obsidian; token-driven so
 * the mark stays legible on the light alabaster theme too.
 */
export function BrandMark({
  size = 32,
  title = "Heimdall",
  withKeyline = false,
}: {
  size?: number;
  title?: string;
  withKeyline?: boolean;
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role="img"
      aria-label={title}
      style={{ display: "block", flexShrink: 0 }}
    >
      <title>{title}</title>
      {withKeyline ? (
        <rect
          x="1"
          y="1"
          width="62"
          height="62"
          rx="14"
          fill="none"
          stroke={color.lineSoft}
          strokeWidth="1"
        />
      ) : null}
      <rect x="8" y="12" width="11" height="40" rx="3" fill={color.yellow} />
      <rect x="45" y="12" width="11" height="40" rx="3" fill={color.ink900} />
      <rect x="19" y="27" width="26" height="11" rx="2.5" fill={color.ink900} />
      <circle cx="38" cy="17" r="6" fill={color.yellow} />
      <circle cx="38" cy="17" r="2.4" fill={color.paper0} opacity="0.6" />
    </svg>
  );
}

export function Wordmark({ size = 22 }: { size?: number }) {
  return (
    <span
      style={{
        fontFamily: font.display,
        fontSize: size,
        fontWeight: 600,
        letterSpacing: "0.16em",
        lineHeight: 1,
        color: color.ink900,
      }}
    >
      HEIMDALL
    </span>
  );
}
