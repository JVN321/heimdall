import { useEffect, useState } from "react";
import { Button } from "@resort/ui";

import { centsToDollarInput } from "../lib/format.js";
import type { LimitsInput, PlayLimits } from "../lib/limits.js";
import {
  errorTextStyle,
  hintStyle,
  innerCardStyle,
  inputStyle,
  labelStyle,
  palette,
  sectionLabelStyle,
  subtitleStyle,
  titleStyle,
} from "../theme.js";

type CapParse = { cents: number | null; error: string | null };
type MinutesParse = { minutes: number | null; error: string | null };

const MAX_CAP_CENTS = 100_000_000; // $1,000,000
const MAX_SESSION_MINUTES = 1_440; // 24h

function parseCap(value: string): CapParse {
  const trimmed = value.trim();
  if (trimmed === "") return { cents: null, error: null };
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return { cents: null, error: "Enter dollars and cents, for example 500 or 250.50." };
  }
  const cents = Math.round(Number(trimmed) * 100);
  if (!Number.isFinite(cents) || cents > MAX_CAP_CENTS) {
    return { cents: null, error: "Keep the daily cap at or below $1,000,000." };
  }
  return { cents, error: null };
}

function parseMinutes(value: string): MinutesParse {
  const trimmed = value.trim();
  if (trimmed === "") return { minutes: null, error: null };
  if (!/^\d+$/.test(trimmed)) {
    return { minutes: null, error: "Whole minutes only, for example 45." };
  }
  const minutes = Number(trimmed);
  if (!Number.isInteger(minutes) || minutes > MAX_SESSION_MINUTES) {
    return { minutes: null, error: "Keep the session limit between 0 and 1,440 minutes." };
  }
  return { minutes, error: null };
}

type LimitsFormProps = {
  limits: PlayLimits;
  saving: boolean;
  onSave: (input: LimitsInput) => void;
};

export function LimitsForm({ limits, saving, onSave }: LimitsFormProps) {
  const [capInput, setCapInput] = useState(() => centsToDollarInput(limits.dailyCapCents));
  const [minutesInput, setMinutesInput] = useState(() =>
    limits.sessionLimitMinutes === null ? "" : String(limits.sessionLimitMinutes),
  );
  const [capTouched, setCapTouched] = useState(false);
  const [minutesTouched, setMinutesTouched] = useState(false);
  const [attempted, setAttempted] = useState(false);

  // Server state is canonical: a successful save or a refetch re-seeds the form.
  useEffect(() => {
    setCapInput(centsToDollarInput(limits.dailyCapCents));
    setMinutesInput(limits.sessionLimitMinutes === null ? "" : String(limits.sessionLimitMinutes));
    setAttempted(false);
    setCapTouched(false);
    setMinutesTouched(false);
  }, [limits.dailyCapCents, limits.sessionLimitMinutes]);

  const cap = parseCap(capInput);
  const minutes = parseMinutes(minutesInput);
  const showCapError = (capTouched || attempted) && cap.error !== null;
  const showMinutesError = (minutesTouched || attempted) && minutes.error !== null;
  const dirty =
    cap.error === null &&
    minutes.error === null &&
    (cap.cents !== limits.dailyCapCents || minutes.minutes !== limits.sessionLimitMinutes);
  const canSave = dirty && !saving;

  return (
    <form
      style={innerCardStyle}
      onSubmit={(event) => {
        event.preventDefault();
        setAttempted(true);
        setCapTouched(true);
        setMinutesTouched(true);
        if (cap.error !== null || minutes.error !== null || !dirty) return;
        onSave({ dailyCapCents: cap.cents, sessionLimitMinutes: minutes.minutes });
      }}
      aria-labelledby="limits-form-heading"
    >
      <p style={sectionLabelStyle}>Self-set limits</p>
      <h3 id="limits-form-heading" style={{ ...titleStyle, fontSize: 18 }}>
        Edit your group-wide limits
      </h3>
      <p style={{ ...subtitleStyle, marginTop: 6, fontSize: 12.5 }}>
        Stricter or looser — both fields are optional. Blank clears that control.
      </p>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 170px), 1fr))",
          gap: 12,
          marginTop: 14,
        }}
      >
        <div>
          <label style={labelStyle} htmlFor="limits-daily-cap">
            Daily cap (USD)
          </label>
          <input
            id="limits-daily-cap"
            name="dailyCap"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            placeholder="e.g. 500"
            value={capInput}
            onChange={(event) => setCapInput(event.target.value)}
            onBlur={() => setCapTouched(true)}
            aria-invalid={showCapError}
            aria-describedby="limits-daily-cap-hint limits-daily-cap-error"
            style={{
              ...inputStyle,
              borderColor: showCapError ? palette.danger : palette.borderStrong,
            }}
          />
          <p id="limits-daily-cap-hint" style={hintStyle}>
            Blank = no daily cap. A $0 cap blocks top-ups immediately. Group-wide, every property.
          </p>
          {showCapError ? (
            <p id="limits-daily-cap-error" style={errorTextStyle} role="alert">
              {cap.error}
            </p>
          ) : null}
        </div>

        <div>
          <label style={labelStyle} htmlFor="limits-session-minutes">
            Session limit (minutes)
          </label>
          <input
            id="limits-session-minutes"
            name="sessionLimitMinutes"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            placeholder="e.g. 45"
            value={minutesInput}
            onChange={(event) => setMinutesInput(event.target.value)}
            onBlur={() => setMinutesTouched(true)}
            aria-invalid={showMinutesError}
            aria-describedby="limits-session-minutes-hint limits-session-minutes-error"
            style={{
              ...inputStyle,
              borderColor: showMinutesError ? palette.danger : palette.borderStrong,
            }}
          />
          <p id="limits-session-minutes-hint" style={hintStyle}>
            Blank = no timer. Whole minutes up to 1,440; the warning starts when this card loads.
          </p>
          {showMinutesError ? (
            <p id="limits-session-minutes-error" style={errorTextStyle} role="alert">
              {minutes.error}
            </p>
          ) : null}
        </div>
      </div>

      <div
        style={{
          marginTop: 14,
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 10,
        }}
      >
        <Button type="submit" variant="primary" disabled={!canSave}>
          {saving ? "Saving…" : dirty ? "Save limits" : "Saved"}
        </Button>
        <span style={{ fontSize: 11.5, color: palette.faint }}>
          Saved to the server in one transaction with an idempotency key.
        </span>
      </div>

      {limits.locked ? (
        <p style={{ ...hintStyle, color: palette.amber }}>
          This account is locked server-side. Raising the cap updates the limit but does not clear
          the <code>locked</code> flag; top-ups stay blocked until support resets it.
        </p>
      ) : null}
    </form>
  );
}
