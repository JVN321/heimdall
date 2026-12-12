import { color } from "./tokens.js";

/**
 * "The Gate" — the Heimdall mark.
 *
 * Two uprights are the gateposts, the lintel joins them, and the red eye is the
 * watchman. Colour comes from theme tokens so the mark inverts with the theme;
 * the eye is always signal red. See docs/12 §3.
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
        <rect x="1" y="1" width="62" height="62" fill="none" stroke={color.line} strokeWidth="2" />
      ) : null}
      <rect x="8" y="12" width="11" height="40" fill={color.blue} />
      <rect x="45" y="12" width="11" height="40" fill={color.ink900} />
      <rect x="19" y="27" width="26" height="11" fill={color.ink900} />
      <circle cx="38" cy="17" r="6" fill={color.red} />
    </svg>
  );
}

export function Wordmark({ size = 22 }: { size?: number }) {
  return (
    <span
      style={{
        fontFamily: '"Space Grotesk", "Inter", Arial, sans-serif',
        fontSize: size,
        fontWeight: 700,
        letterSpacing: "-0.02em",
        lineHeight: 1,
        color: color.ink900,
      }}
    >
      HEIMDALL
    </span>
  );
}
