import type { CSSProperties, ReactNode } from "react";

import { Skeleton, SkeletonCard, SkeletonText } from "@resort/ui";

/**
 * Busy region for a screen that is still loading. Every skeleton node is
 * `aria-hidden`; the region carries the accessible status so assistive tech
 * hears "Loading …" once instead of the raw placeholder markup.
 */
export function LoadingRegion({
  label,
  children,
  style,
}: {
  label: string;
  children: ReactNode;
  style?: CSSProperties;
}) {
  return (
    <div role="status" aria-busy="true" aria-label={label} style={style}>
      {children}
    </div>
  );
}

/** Placeholder KPI tiles for an admin rollup. */
export function KpiSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="hd-kpi-grid">
      {Array.from({ length: count }, (_, index) => (
        <SkeletonCard key={index} lines={1} titleHeight={10} />
      ))}
    </div>
  );
}

/** Placeholder list rows: a hairline row per entity with two text lines. */
export function RowSkeletons({ rows = 4, lines = 2 }: { rows?: number; lines?: number }) {
  return (
    <div>
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          style={{
            display: "grid",
            gap: 7,
            padding: "13px 0",
            borderBottom: "1px solid var(--hd-hairline)",
          }}
        >
          <Skeleton width={index % 2 === 0 ? "34%" : "46%"} height={12} radius={6} />
          <SkeletonText lines={lines} widths={["72%", "48%"]} />
        </div>
      ))}
    </div>
  );
}

/** Two-column detail placeholder (main column + side panel). */
export function SplitSkeleton() {
  return (
    <div className="hd-split">
      <SkeletonCard lines={4} />
      <SkeletonCard lines={3} />
    </div>
  );
}
