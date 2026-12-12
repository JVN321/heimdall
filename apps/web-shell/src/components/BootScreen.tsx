import {
  BrandMark,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ShadcnButton as Button,
  color,
  font,
} from "@resort/ui";

const centered = {
  minHeight: "100dvh",
  display: "grid" as const,
  placeItems: "center" as const,
  padding: 24,
  background: "transparent",
  color: color.ink900,
};

export function BootScreen() {
  return (
    <div style={centered}>
      <div
        aria-busy="true"
        aria-live="polite"
        style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}
      >
        <BrandMark size={56} />
        <p
          className="hd-gold-text"
          style={{
            margin: 0,
            fontFamily: font.display,
            fontSize: 13,
            fontWeight: 600,
            letterSpacing: "0.18em",
          }}
        >
          HEIMDALL
        </p>
        <p style={{ margin: 0, fontSize: 14, color: color.ink600 }}>Opening your account…</p>
      </div>
    </div>
  );
}

export type BootFailureProps = {
  message: string;
  isRetrying: boolean;
  onRetry: () => void;
};

/** Terminal state for a failed `me` probe: one error card, never a retry loop. */
export function BootFailure({ message, isRetrying, onRetry }: BootFailureProps) {
  return (
    <div style={centered}>
      <Card role="alert" style={{ width: "100%", maxWidth: 440 }}>
        <CardHeader>
          <BrandMark size={40} />
          <CardTitle style={{ fontSize: 24 }}>The resort is not answering.</CardTitle>
        </CardHeader>
        <CardContent style={{ display: "grid", gap: 12 }}>
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: color.ink600 }}>{message}</p>
          <Button
            onClick={onRetry}
            disabled={isRetrying}
            style={{ justifySelf: "start" }}
          >
            {isRetrying ? "Retrying…" : "Retry"}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
