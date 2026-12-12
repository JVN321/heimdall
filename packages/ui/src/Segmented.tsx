import { color, radius, shadow } from "./tokens.js";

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
        border: `2px solid ${color.line}`,
        borderRadius: radius.card,
        overflow: "hidden",
        background: color.paper1,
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
              minHeight: 48,
              padding: "0 10px",
              border: "none",
              background: active ? color.ink900 : "transparent",
              color: active ? color.paper0 : color.ink900,
              fontFamily: "inherit",
              fontSize: 12.5,
              fontWeight: 700,
              letterSpacing: "0.02em",
              cursor: "pointer",
              boxShadow: active ? shadow.none : "none",
              transition: "background 120ms",
            }}
          >
            {option.label}
            {option.count !== undefined ? (
              <span
                className="hd-tabular"
                style={{
                  fontSize: 10,
                  padding: "1px 5px",
                  borderRadius: radius.pill,
                  border: `1px solid ${active ? color.paper0 : color.lineSoft}`,
                  color: active ? color.paper0 : color.ink600,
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
