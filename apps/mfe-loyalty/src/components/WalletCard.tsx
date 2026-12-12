import { formatPoints } from "../lib/format.js";
import { tierProgress } from "../lib/tier.js";
import type { Wallet } from "../lib/api.js";
import { badgeStyle, cardStyle, eyebrowStyle, mutedStyle, theme } from "../theme.js";

export type WalletCardProps = {
  wallet: Wallet;
  propertyName?: string;
};

export function WalletCard({ wallet, propertyName }: WalletCardProps) {
  const progress = tierProgress(wallet.tierCredits);
  const goalLabel = progress.nextThreshold
    ? `${formatPoints(progress.nextThreshold)} tier credits`
    : "top tier reached";

  return (
    <section style={cardStyle} aria-labelledby="loyalty-wallet-title">
      <p style={eyebrowStyle}>{propertyName ?? "Resort group"}</p>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <h2 id="loyalty-wallet-title" style={{ margin: 0, fontSize: "1.2rem" }}>
          Loyalty wallet
        </h2>
        <span style={badgeStyle}>{wallet.tier}</span>
      </div>

      <p style={{ margin: 0, fontSize: "clamp(2rem, 5vw, 2.75rem)", fontWeight: 700, color: theme.text }}>
        {formatPoints(wallet.points)}
        <span style={{ fontSize: "1rem", fontWeight: 500, color: theme.textMuted, marginLeft: 6 }}>
          pts
        </span>
      </p>

      <div
        role="progressbar"
        aria-label={`Progress to ${progress.nextTier ?? "top tier"}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress.progressPct}
        style={{ height: 8, background: theme.surfaceAlt, borderRadius: 999, overflow: "hidden" }}
      >
        <div
          style={{
            width: `${progress.progressPct}%`,
            height: "100%",
            background: `linear-gradient(90deg, ${theme.gold}, ${theme.goldBright})`,
            borderRadius: 999,
          }}
        />
      </div>

      <p style={mutedStyle}>
        {progress.nextTier ? (
          <>
            {formatPoints(wallet.tierCredits)} / {goalLabel} ·{" "}
            <strong style={{ color: theme.text }}>{formatPoints(progress.remainingToNext)}</strong> to{" "}
            {progress.nextTier}
          </>
        ) : (
          <>Chairman tier · {formatPoints(wallet.tierCredits)} rolling tier credits</>
        )}
      </p>
      <p style={{ ...mutedStyle, fontSize: 11 }}>
        {progress.progressPct}% through the {progress.tier} band · wallet v{wallet.version}
      </p>
    </section>
  );
}
