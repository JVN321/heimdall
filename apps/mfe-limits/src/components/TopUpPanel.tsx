import { Button } from "@resort/ui";

import { formatCents } from "../lib/format.js";
import { isCapReached, topUpBlockReason, type PlayLimits } from "../lib/limits.js";
import {
  hintStyle,
  innerCardStyle,
  palette,
  sectionLabelStyle,
  subtitleStyle,
  titleStyle,
} from "../theme.js";
import type { NoticeTone } from "./LockBanner.js";

type TopUpPanelProps = {
  limits: PlayLimits;
  onNotice: (tone: NoticeTone, text: string) => void;
};

/**
 * The contract has no top-up mutation, so this guard is honest about being a
 * local mirror of `topUpCheck`: the button disables on the same conditions and
 * the copy states that no wallet was credited.
 */
export function TopUpPanel({ limits, onNotice }: TopUpPanelProps) {
  const blockedReason = topUpBlockReason(limits);
  const blocked = limits.locked || isCapReached(limits);

  return (
    <section style={innerCardStyle} aria-labelledby="limits-topup-heading">
      <p style={sectionLabelStyle}>Wallet top-up</p>
      <h3 id="limits-topup-heading" style={{ ...titleStyle, fontSize: 18 }}>
        Top up gaming wallet
      </h3>
      <p style={{ ...subtitleStyle, marginTop: 6, fontSize: 12.5 }}>
        Blocked when the server lock is set or today's spend has reached the cap. Current spend:{" "}
        <strong style={{ color: palette.text }}>{formatCents(limits.spentTodayCents)}</strong>
        {limits.dailyCapCents === null
          ? " with no cap configured."
          : ` of ${formatCents(limits.dailyCapCents)}.`}
      </p>

      <div style={{ marginTop: 12 }}>
        <Button
          type="button"
          variant="primary"
          disabled={blocked}
          onClick={() => {
            if (blockedReason !== null) {
              onNotice("danger", `Top-up blocked by the local demo guard. ${blockedReason}`);
              return;
            }
            onNotice(
              "info",
              "Demo guard passed: under the cap and not locked, so a real top-up would be allowed. The contract exposes no top-up mutation, so no wallet was credited — this is where the prototype stops.",
            );
          }}
          style={{ width: "100%" }}
        >
          Top up wallet
        </Button>
      </div>

      <p
        role="status"
        style={{
          margin: "10px 0 0",
          fontSize: 12.5,
          lineHeight: 1.5,
          color: blocked ? palette.danger : palette.green,
        }}
      >
        {blockedReason ?? "Guard: top-ups allowed — under the cap and no server lock is set."}
      </p>

      <p style={hintStyle}>
        Demo guard only. The real top-up mutation would re-run this check inside Postgres before
        touching the wallet; <code>locked</code> and <code>spentTodayCents</code> above are
        server-authoritative.
      </p>
    </section>
  );
}
