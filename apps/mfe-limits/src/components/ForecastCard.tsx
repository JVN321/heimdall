import { Fragment } from "react";
import type { CSSProperties } from "react";
import { Skeleton } from "@resort/ui";

import {
  FORECAST_HINT,
  forecastCopy,
  type Forecast,
  type ForecastLine,
} from "../lib/forecast.js";
import {
  hintStyle,
  palette,
  sectionHeadingStyle,
  sectionLabelStyle,
  sectionStyle,
  srOnlyStyle,
} from "../theme.js";

export type ForecastCardProps = {
  forecast: Forecast | undefined;
  /** True while the forecast read is still in flight. */
  isLoading: boolean;
  /** Present when the forecast read failed; the limits screen keeps working. */
  errorText: string | null;
  /** Server lock flag: a locked account cannot be forecast forward. */
  locked: boolean;
};

const lineStyle: CSSProperties = {
  margin: 0,
  fontFamily: "inherit",
  fontSize: 14,
  lineHeight: 1.55,
  color: palette.ink,
  fontVariantNumeric: "tabular-nums",
  overflowWrap: "break-word",
};

const emphasisStyle: CSSProperties = {
  fontWeight: 700,
  color: palette.ink,
};

function CopyLine({ line }: { line: ForecastLine }) {
  return (
    <p style={lineStyle}>
      {line.segments.map((segment, index) => (
        <Fragment key={`${line.id}-${String(index)}`}>
          {segment.strong ? <strong style={emphasisStyle}>{segment.text}</strong> : segment.text}
        </Fragment>
      ))}
    </p>
  );
}

/**
 * The pace forecast is advisory: it prints the server's rate and projection and
 * never derives a second one. A failed read degrades to the hint so the cap,
 * balances and simulator stay usable, and a failed refetch keeps the last good
 * projection rather than blanking it. Flat section with a hairline divider.
 */
export function ForecastCard({ forecast, isLoading, errorText, locked }: ForecastCardProps) {
  const copy = forecast ? forecastCopy(forecast, locked) : null;
  const showError = errorText !== null && copy === null;

  return (
    <section
      role="group"
      aria-labelledby="limits-forecast-heading"
      style={{ ...sectionStyle, display: "grid", gap: 8 }}
    >
      <div>
        <p style={sectionLabelStyle}>Predictive</p>
        <h3 id="limits-forecast-heading" style={sectionHeadingStyle}>
          Pace forecast
        </h3>
      </div>

      <div style={{ display: "grid", gap: 8, minWidth: 0 }}>
        {copy !== null ? (
          copy.lines.map((line) => <CopyLine key={line.id} line={line} />)
        ) : isLoading ? (
          <div style={{ display: "grid", gap: 8 }} aria-busy="true">
            <span role="status" style={srOnlyStyle}>
              Loading forecast…
            </span>
            <Skeleton width="82%" height={14} />
            <Skeleton width="64%" height={14} />
          </div>
        ) : null}

        {showError ? (
          <p role="status" style={{ ...hintStyle, color: palette.red }}>
            {errorText}
          </p>
        ) : null}

        <p style={hintStyle}>{FORECAST_HINT}</p>
      </div>
    </section>
  );
}
