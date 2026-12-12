import { color, radius } from "./tokens.js";

export type SegmentOption<T extends string> = { id: T; label: string; count?: number };

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: {
  options: ReadonlyArray<SegmentOption<T>>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      style={{
        display: "grid",
        gridTemplateColumns: `repeat(${options.length}, 1fr)`,
        border: `1px solid ${color.lineSoft}`,
        borderRadius: radius.card,
        overflow: "hidden",
        background: "var(--hd-glass)",
        backdropFilter: "blur(16px)",
        WebkitBackdropFilter: "blur(16px)",
        padding: 4,
        gap: 4,
      }}
    >
      {options.map((option) => {
        const active = option.id === value;
        return (
          <button
            key={option.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(option.id)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
              minHeight: 44,
              padding: "0 10px",
              border: "none",
              borderRadius: radius.soft,
              background: active
                ? "linear-gradient(135deg, var(--hd-gold-bright), var(--hd-yellow) 60%)"
                : "transparent",
              color: active ? "#14100A" : color.ink600,
              fontFamily: "inherit",
              fontSize: 12.5,
              fontWeight: 700,
              letterSpacing: "0.02em",
              cursor: "pointer",
              transition: "background 140ms, color 140ms",
            }}
          >
            {option.label}
            {option.count !== undefined ? (
              <span
                className="hd-tabular"
                style={{
                  fontSize: 10,
                  padding: "1px 6px",
                  borderRadius: radius.pill,
                  border: `1px solid ${active ? "rgba(20,16,10,0.28)" : color.lineSoft}`,
                  color: active ? "#14100A" : color.ink600,
                }}
              >
                {option.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
