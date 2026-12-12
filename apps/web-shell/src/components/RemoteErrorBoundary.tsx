import { Component, type ErrorInfo, type ReactNode } from "react";

import { border, color, font, glass, radius, shadow } from "@resort/ui";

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
          <section
            role="alert"
            style={{
              border: `1px solid ${color.red}`,
              borderRadius: radius.card,
              background: `linear-gradient(158deg, rgba(224, 113, 107, 0.16), rgba(224, 113, 107, 0.02)), ${glass.background}`,
              backdropFilter: glass.backdropFilter,
              WebkitBackdropFilter: glass.WebkitBackdropFilter,
              boxShadow: shadow.raised,
              padding: 16,
            }}
          >
            <p style={{ margin: 0, fontSize: 10, fontWeight: 700, letterSpacing: "0.14em", color: color.red }}>
              REMOTE OFFLINE · {this.props.remote}
            </p>
            <h2 style={{ margin: "0.25rem 0" }}>This section is unavailable.</h2>
            <p style={{ margin: "0 0 12px", opacity: 0.7 }}>
              The rest of the app keeps working. {error.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                background: "var(--hd-glass)",
                border: border.glass,
                borderRadius: 14,
                color: color.ink900,
                fontFamily: font.body,
                fontWeight: 700,
                cursor: "pointer",
                minHeight: 44,
                padding: "0 12px",
              }}
            >
              Reload page
            </button>
          </section>
        )
      );
    }
    return this.props.children;
  }
}

/** Suspense fallback for a remote chunk that is still loading. */
export function RemoteLoading({ remote }: { remote: string }): ReactNode {
  return (
    <section
      aria-busy="true"
      style={{
        border: border.glass,
        borderRadius: radius.card,
        background: glass.background,
        backdropFilter: glass.backdropFilter,
        WebkitBackdropFilter: glass.WebkitBackdropFilter,
        boxShadow: shadow.raised,
        padding: 16,
      }}
    >
      Loading {remote}…
    </section>
  );
}
