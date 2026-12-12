import { forwardRef } from "react";
import type { CSSProperties, HTMLAttributes } from "react";

import { cn } from "../../lib/utils.js";

/**
 * Loading placeholders. Purely decorative (every node is `aria-hidden`); put
 * `aria-busy` on the region that is loading. The shimmer is a CSS pseudo-element
 * animation and is disabled under `prefers-reduced-motion`.
 */
export interface SkeletonProps extends HTMLAttributes<HTMLDivElement> {
  width?: CSSProperties["width"];
  height?: CSSProperties["height"];
  radius?: CSSProperties["borderRadius"];
}

export const Skeleton = forwardRef<HTMLDivElement, SkeletonProps>(
  ({ className, width, height, radius, style, ...props }, ref) => (
    <div
      ref={ref}
      aria-hidden="true"
      className={cn("hd-ui-skeleton", className)}
      style={{ width, height, borderRadius: radius, ...style }}
      {...props}
    />
  ),
);
Skeleton.displayName = "Skeleton";

export interface SkeletonTextProps extends HTMLAttributes<HTMLDivElement> {
  /** Number of lines (default 3). */
  lines?: number;
  /** Per-line widths; the last line defaults to 62%. */
  widths?: ReadonlyArray<string | number>;
}

export const SkeletonText = forwardRef<HTMLDivElement, SkeletonTextProps>(
  ({ lines = 3, widths, className, style, ...props }, ref) => {
    const count = Math.max(1, Math.floor(lines));
    return (
      <div
        ref={ref}
        aria-hidden="true"
        className={cn("hd-ui-skeleton-text", className)}
        style={style}
        {...props}
      >
        {Array.from({ length: count }, (_, index) => (
          <span
            key={index}
            className="hd-ui-skeleton hd-ui-skeleton-line"
            style={{ width: widths?.[index] ?? (index === count - 1 ? "62%" : "100%") }}
          />
        ))}
      </div>
    );
  },
);
SkeletonText.displayName = "SkeletonText";

export interface SkeletonCardProps extends HTMLAttributes<HTMLDivElement> {
  /** Body lines under the title bar (default 3). */
  lines?: number;
  /** Reserve a media block at the top of the card. */
  media?: boolean;
  /** Headline-width bar height in px (default 14). */
  titleHeight?: number;
}

export const SkeletonCard = forwardRef<HTMLDivElement, SkeletonCardProps>(
  ({ lines = 3, media = false, titleHeight = 14, className, ...props }, ref) => (
    <div
      ref={ref}
      aria-hidden="true"
      className={cn("hd-ui-skeleton-card", className)}
      {...props}
    >
      {media ? <Skeleton className="hd-ui-skeleton-media" /> : null}
      <Skeleton width="42%" height={titleHeight} />
      <SkeletonText lines={lines} />
    </div>
  ),
);
SkeletonCard.displayName = "SkeletonCard";
