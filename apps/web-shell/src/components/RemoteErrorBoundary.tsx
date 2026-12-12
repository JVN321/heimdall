import { Component, type ErrorInfo, type ReactNode } from "react";

import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ShadcnButton as Button,
  SkeletonCard,
  color,
} from "@resort/ui";

import { LoadingRegion } from "./Skeletons.js";

export type RemoteErrorBoundaryProps = {
  /** Remote name (`mfe_loyalty`, …) shown in the fallback and console diagnostics. */
  remote: string;
  children: ReactNode;
  fallback?: (error: Error, reset: () => void) => ReactNode;
};

type RemoteErrorBoundaryState = {
  error: Error | null;
};

/**
 * Fault isolation for a federated remote. A stopped or broken remote rejects its
 * dynamic import while React renders, which unmounts the whole shell unless a
 * boundary catches it. React.lazy caches that rejection, so the default recovery
 * is a full reload; a custom fallback gets `reset` for render-level failures.
 */
export class RemoteErrorBoundary extends Component<
  RemoteErrorBoundaryProps,
  RemoteErrorBoundaryState
> {
  constructor(props: RemoteErrorBoundaryProps) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: unknown): RemoteErrorBoundaryState {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(`[remote:${this.props.remote}] is unreachable`, error, info.componentStack);
  }

  private readonly reset = (): void => {
    this.setState({ error: null });
  };

  override render(): ReactNode {
    const { error } = this.state;
    if (error) {
      return (
        this.props.fallback?.(error, this.reset) ?? (
          <Card role="alert" tone="red">
            <CardHeader>
              <Badge variant="red">Remote offline · {this.props.remote}</Badge>
              <CardTitle>This section is unavailable.</CardTitle>
            </CardHeader>
            <CardContent style={{ display: "grid", gap: 12 }}>
              <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: color.ink600 }}>
                The rest of the app keeps working. {error.message}
              </p>
              <Button
                variant="secondary"
                onClick={() => window.location.reload()}
                style={{ justifySelf: "start" }}
              >
                Reload page
              </Button>
            </CardContent>
          </Card>
        )
      );
    }
    return this.props.children;
  }
}

/** Suspense fallback for a remote chunk that is still loading. */
export function RemoteLoading({ remote }: { remote: string }): ReactNode {
  return (
    <LoadingRegion label={`Loading ${remote}`}>
      <div className="hd-grid">
        <SkeletonCard lines={2} titleHeight={16} />
        <div className="hd-split">
          <SkeletonCard lines={4} />
          <SkeletonCard lines={3} />
        </div>
      </div>
    </LoadingRegion>
  );
}
