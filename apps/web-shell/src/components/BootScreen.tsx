import {
  BrandMark,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ShadcnButton as Button,
  Skeleton,
  Wordmark,
  color,
} from "@resort/ui";

import { LoadingRegion } from "./Skeletons.js";

const centered = {
  minHeight: "100dvh",
  display: "grid" as const,
  placeItems: "center" as const,
  padding: 24,
  background: "transparent",
  color: color.ink900,
};

/**
 * Session boot: the mark plus a shaped placeholder, so the first paint already
 * has the weight and rhythm of the account surface rather than a bare spinner.
 */
export function BootScreen() {
  return (
    <div style={centered}>
      <LoadingRegion
        label="Opening your account"
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 16,
          width: "100%",
          maxWidth: 320,
        }}
      >
        <BrandMark size={56} />
        <Wordmark size={18} />
        <div style={{ display: "grid", gap: 10, width: "100%", justifyItems: "center" }}>
          <Skeleton width="62%" height={16} radius={8} />
          <Skeleton width="88%" height={12} radius={6} />
          <Skeleton width="48%" height={12} radius={6} />
        </div>
      </LoadingRegion>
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
