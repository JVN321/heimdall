import type { CSSProperties, HTMLAttributes, ReactNode } from "react";

import { Badge, type BadgeProps } from "./components/ui/badge.js";
import { type CardTone as UiCardTone } from "./components/ui/card.js";
import { cn } from "./lib/utils.js";

/**
 * Legacy `Card` + `Pill` — delegate to the shadcn primitives. `CardTone` gains
 * `"orange"`; the old tones keep their names so downstream apps compile until
 * Wave 3 migrates them.
 */
export type CardTone = UiCardTone;

const TONE_CLASS: Record<CardTone, string> = {
  plain: "hd-ui-card-tone-plain",
  orange: "hd-ui-card-tone-orange",
  yellow: "hd-ui-card-tone-yellow",
  blue: "hd-ui-card-tone-blue",
  red: "hd-ui-card-tone-red",
  green: "hd-ui-card-tone-green",
};

export function Card({
  children,
  tone = "plain",
  raised = true,
  padding = 18,
  style,
  className,
  ...rest
}: HTMLAttributes<HTMLDivElement> & {
  children: ReactNode;
  tone?: CardTone;
  raised?: boolean;
  padding?: number;
}) {
  return (
    <div
      {...rest}
      className={cn("hd-ui-card", TONE_CLASS[tone], !raised && "hd-ui-card-flat", className)}
      style={{ padding, ...style }}
    >
      {children}
    </div>
  );
}

export type PillTone = "ink" | "blue" | "yellow" | "red" | "green" | "quiet";

/** Legacy pill tones onto badge variants — `ink` becomes the orange fill. */
const PILL_TONE: Record<PillTone, BadgeProps["variant"]> = {
  ink: "orange",
  blue: "blue",
  yellow: "yellow",
  red: "destructive",
  green: "success",
  quiet: "quiet",
};

export function Pill({
  children,
  tone = "quiet",
  style,
}: {
  children: ReactNode;
  tone?: PillTone;
  style?: CSSProperties;
}) {
  return (
    <Badge variant={PILL_TONE[tone]} className="hd-ui-pill" style={style}>
      {children}
    </Badge>
  );
}
