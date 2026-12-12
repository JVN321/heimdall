import type { CSSProperties } from "react";

/**
 * Sketch-line icon set — 24px grid, 1.75px stroke, round caps.
 *
 * Paths are deliberately off-grid by fractions of a pixel so they read as pen
 * drawings rather than exported icon-font glyphs. See docs/12 §7.
 */
export type IconName =
  | "home"
  | "wallet"
  | "ticket"
  | "shield"
  | "scan"
  | "sun"
  | "moon"
  | "spark"
  | "sparkles"
  | "clock"
  | "check"
  | "lock"
  | "arrow"
  | "plus"
  | "minus"
  | "eye"
  | "chevron"
  | "close"
  | "user"
  | "sliders"
  | "calendar"
  | "coins"
  | "building"
  | "logs"
  | "trending"
  | "trash"
  | "edit"
  | "ban"
  | "qr"
  | "refresh"
  | "filter"
  | "gift"
  | "alert"
  | "card";

const PATHS: Record<IconName, readonly string[]> = {
  home: ["M4.2 11.4 12 4.2l7.8 7.2", "M6.6 10.2V19.8h10.8v-9.6", "M10.6 19.8v-4.8h3v4.8"],
  wallet: [
    "M3.2 8.4h17.6v11.2H3.2z",
    "M3.2 8.4l1.9-3.9h13.8l1.9 3.9",
    "M16.9 14a1.5 1.5 0 1 0 0.1 0z",
  ],
  ticket: [
    "M4.2 6.8h15.6v3.7a2.1 2.1 0 0 0 0 4.2v3.5H4.2v-3.5a2.1 2.1 0 0 0 0-4.2z",
    "M13.2 6.8v12.4",
  ],
  shield: ["M12 3.4 18.8 6v6c0 4.4-3 7.4-6.8 8.6-3.8-1.2-6.8-4.2-6.8-8.6V6z", "m8.9 12.1 2.2 2.3 4.1-4.6"],
  scan: [
    "M4.2 9V4.2h4.7",
    "M15.1 4.2h4.7V9",
    "M19.8 15.1v4.7h-4.7",
    "M9 19.8H4.2v-4.7",
    "M4.4 12.1h15.2",
  ],
  sun: [
    "M12 7.4a4.6 4.6 0 1 0 0.1 0z",
    "M12 3.2v1.6",
    "M12 19.2v1.6",
    "M3.2 12h1.6",
    "M19.2 12h1.6",
    "m5.8 5.8 1.1 1.1",
    "m17.1 17.1 1.1 1.1",
    "m18.2 5.8-1.1 1.1",
    "m6.9 17.1-1.1 1.1",
  ],
  moon: ["M19.8 14.6A8.1 8.1 0 0 1 9.4 4.2a8.6 8.6 0 1 0 10.4 10.4z"],
  spark: [
    "M12 3.4c.4 4.2 1.7 5.5 5.9 5.9-4.2.4-5.5 1.7-5.9 5.9-.4-4.2-1.7-5.5-5.9-5.9 4.2-.4 5.5-1.7 5.9-5.9z",
  ],
  sparkles: [
    "M12 4.2c.3 3 1.2 3.9 4.2 4.2-3 .3-3.9 1.2-4.2 4.2-.3-3-1.2-3.9-4.2-4.2 3-.3 3.9-1.2 4.2-4.2z",
    "M18.4 14.6c.2 1.6.7 2.1 2.3 2.3-1.6.2-2.1.7-2.3 2.3-.2-1.6-.7-2.1-2.3-2.3 1.6-.2 2.1-.7 2.3-2.3z",
    "M6.1 15.4c.15 1.2.5 1.55 1.7 1.7-1.2.15-1.55.5-1.7 1.7-.15-1.2-.5-1.55-1.7-1.7 1.2-.15 1.55-.5 1.7-1.7z",
  ],
  clock: ["M12 3.9a8.1 8.1 0 1 0 0.1 0z", "M12 7.4V12l3 2.1"],
  check: ["m4.3 12.4 4.6 4.6L19.8 5.9"],
  lock: ["M5.4 10.4h13.2v9.3H5.4z", "M8.4 10.4V8a3.6 3.6 0 0 1 7.2 0v2.4", "M12 14.2v2"],
  arrow: ["M4.6 12h13.2", "m13.4 6.9 5.1 5.1-5.1 5.1"],
  plus: ["M12 4.8v14.4", "M4.8 12h14.4"],
  minus: ["M4.8 12h14.4"],
  eye: ["M2.9 12s3.6-6.1 9.1-6.1 9.1 6.1 9.1 6.1-3.6 6.1-9.1 6.1S2.9 12 2.9 12z", "M12 9.5a2.5 2.5 0 1 0 0.1 0z"],
  chevron: ["m9.2 5.8 6.1 6.2-6.1 6.2"],
  close: ["m6.2 6.2 11.6 11.6", "m17.8 6.2-11.6 11.6"],
  user: ["M12 4.2a3.6 3.6 0 1 0 0.1 0z", "M4.8 20.1c.6-4 3.4-6 7.2-6s6.6 2 7.2 6"],
  sliders: ["M4.4 7.2h15.2", "M4.4 16.6h15.2", "M9.2 5.1v4.2", "M15.1 14.5v4.2"],
  calendar: ["M4.4 6.2h15.2v13.4H4.4z", "M4.4 10.1h15.2", "M8.2 4.2v4", "M15.8 4.2v4"],
  coins: [
    "M8.2 8.6a3.7 3.7 0 1 0 0.1 0z",
    "M16.6 15.4a3.7 3.7 0 1 0 0.1 0z",
    "M8.2 12.3c3.4.2 4.8 1.6 5 5",
  ],
  building: [
    "M4.4 20.2V7.2h6.4v13",
    "M10.8 20.2v-9.4h6v9.4",
    "M16.8 20.2V4.8h2.8v15.4",
    "M7.4 10.2h.01",
    "M7.4 13.6h.01",
    "M13.4 8.6h.01",
    "M13.4 13.4h.01",
    "M2.6 20.2h18.8",
  ],
  logs: [
    "M6.2 3.6h8l3.6 3.6v13.2H6.2z",
    "M14.2 3.6v4h4",
    "M8.8 11h6.4",
    "M8.8 14.4h6.4",
    "M8.8 17.4h4",
  ],
  trending: ["m4.2 16.4 4.6-5.4 3.4 3 6.6-7.6", "M15 6.4h3.6V10"],
  trash: [
    "M4.6 6.6h14.8",
    "M9.2 6.6V4.4h5.6v2.2",
    "M6.2 6.6l.9 13h9.8l.9-13",
    "M10.1 10.4v5.6",
    "M13.9 10.4v5.6",
  ],
  edit: ["m4.6 15.8-.6 4.2 4.2-.6L19 8.6l-3.6-3.6z", "m13.4 5 3.6 3.6"],
  ban: ["M12 3.6a8.4 8.4 0 1 0 0.1 0z", "m6.1 6.1 11.8 11.8"],
  qr: [
    "M4.4 4.4h5.2v5.2H4.4z",
    "M14.4 4.4h5.2v5.2h-5.2z",
    "M4.4 14.4h5.2v5.2H4.4z",
    "M14.4 14.4h1.6v1.6h-1.6z",
    "M18 14.4h1.6v1.6H18z",
    "M14.4 18h1.6v1.6h-1.6z",
    "M18 18h1.6v1.6H18z",
  ],
  refresh: ["M20.2 12a8.2 8.2 0 1 1-2.4-5.8", "M17.8 3.6v3.8h-3.8"],
  filter: ["M4.2 5.4h15.6L14 11v7.6l-4-2.4V11z"],
  gift: [
    "M4.2 10.2h15.6v9.4H4.2z",
    "M4.2 6.4h15.6v3.8H4.2z",
    "M12 6.4v13.2",
    "M12 6.4c-1.6 0-3.2-1-3.2-2.4 0-1.2 1-2.2 2.3-2.2.8 0 1.7.7 1.7 2",
    "M12 6.4c1.6 0 3.2-1 3.2-2.4 0-1.2-1-2.2-2.3-2.2-.8 0-1.7.7-1.7 2",
  ],
  alert: ["M12 4.2 21 19.4H3z", "M12 10v4.2", "M12 17.2h.01"],
  card: ["M3.4 6.2h17.2v11.6H3.4z", "M3.4 9.8h17.2", "M6.4 14.6h4.2"],
};

export type IconProps = {
  name: IconName;
  size?: number;
  strokeWidth?: number;
  color?: string;
  /** Provide a label only when the icon is not paired with visible text. */
  label?: string;
  style?: CSSProperties;
};

export function Icon({
  name,
  size = 24,
  strokeWidth = 1.75,
  color = "currentColor",
  label,
  style,
}: IconProps) {
  const paths = PATHS[name];
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      style={{ display: "block", flexShrink: 0, ...style }}
    >
      {label ? <title>{label}</title> : null}
      {paths.map((d, index) => (
        <path key={index} d={d} />
      ))}
    </svg>
  );
}
