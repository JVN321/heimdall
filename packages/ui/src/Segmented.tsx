import { color } from "./tokens.js";
import { TabsList, TabsTrigger } from "./components/ui/tabs.js";

export type SegmentOption<T extends string> = { id: T; label: string; count?: number };

/**
 * Legacy `Segmented` — mapped onto the flat `TabsList`/`TabsTrigger` pill
 * style. API unchanged so existing screens compile until Wave 3.
 */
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
    <TabsList
      aria-label={ariaLabel}
      style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}
    >
      {options.map((option) => {
        const active = option.id === value;
        return (
          <TabsTrigger
            key={option.id}
            value={option.id}
            active={active}
            onClick={() => onChange(option.id)}
          >
            {option.label}
            {option.count !== undefined ? (
              <span
                className="hd-tabular"
                style={{
                  fontSize: 10,
                  padding: "1px 6px",
                  borderRadius: 999,
                  border: `1px solid ${active ? "rgba(0, 0, 0, 0.32)" : color.lineSoft}`,
                  color: active ? "var(--primary-foreground)" : color.ink600,
                }}
              >
                {option.count}
              </span>
            ) : null}
          </TabsTrigger>
        );
      })}
    </TabsList>
  );
}
