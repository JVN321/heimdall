import { forwardRef } from "react";
import type { HTMLAttributes } from "react";

import { cn } from "../../lib/utils.js";

export type CardTone = "plain" | "orange" | "yellow" | "blue" | "red" | "green";

const TONE_CLASS: Record<CardTone, string> = {
  plain: "hd-ui-card-tone-plain",
  orange: "hd-ui-card-tone-orange",
  yellow: "hd-ui-card-tone-yellow",
  blue: "hd-ui-card-tone-blue",
  red: "hd-ui-card-tone-red",
  green: "hd-ui-card-tone-green",
};

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  tone?: CardTone;
}

/** Flat near-opaque surface: hairline border, one soft shadow, no card blur. */
export const Card = forwardRef<HTMLDivElement, CardProps>(
  ({ className, tone = "plain", ...props }, ref) => (
    <div ref={ref} className={cn("hd-ui-card", TONE_CLASS[tone], className)} {...props} />
  ),
);
Card.displayName = "Card";

export const CardHeader = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn("hd-ui-card-header", className)} {...props} />
  ),
);
CardHeader.displayName = "CardHeader";

export const CardTitle = forwardRef<HTMLHeadingElement, HTMLAttributes<HTMLHeadingElement>>(
  ({ className, ...props }, ref) => (
    <h3 ref={ref} className={cn("hd-ui-card-title", className)} {...props} />
  ),
);
CardTitle.displayName = "CardTitle";

export const CardDescription = forwardRef<HTMLParagraphElement, HTMLAttributes<HTMLParagraphElement>>(
  ({ className, ...props }, ref) => (
    <p ref={ref} className={cn("hd-ui-card-desc", className)} {...props} />
  ),
);
CardDescription.displayName = "CardDescription";

export const CardContent = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn("hd-ui-card-content", className)} {...props} />
  ),
);
CardContent.displayName = "CardContent";

export const CardFooter = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn("hd-ui-card-footer", className)} {...props} />
  ),
);
CardFooter.displayName = "CardFooter";
