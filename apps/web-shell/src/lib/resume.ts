/**
 * Foreground-resume signal shared by every host.
 *
 * The APK's injected bridge turns Capacitor's `resume` into a
 * `heimdall:resume` DOM event; a browser has no such event, so visibility
 * changes are the closest analogue. Both funnel through one deduped trigger:
 * Android can emit resume + visibility for a single foreground transition.
 */

export interface RegisterResumeOptions {
  /** Collapse duplicate resume signals; default 1500 ms. */
  minIntervalMs?: number;
}

/**
 * Runs `onResume` when the app comes back to the foreground. Errors are
 * contained. Returns an idempotent disposer.
 */
export function registerResume(
  onResume: () => void | Promise<void>,
  options: RegisterResumeOptions = {},
): () => void {
  if (typeof window === "undefined") return () => undefined;

  const minIntervalMs = options.minIntervalMs ?? 1500;
  let lastRunAt = 0;
  let disposed = false;

  const trigger = (): void => {
    if (disposed) return;
    const now = Date.now();
    if (now - lastRunAt < minIntervalMs) return;
    lastRunAt = now;
    try {
      const result = onResume();
      if (result instanceof Promise) {
        void result.catch(() => undefined);
      }
    } catch {
      // A failed refresh must never break the resume listener.
    }
  };

  const onNativeResume = (): void => trigger();
  const onVisibilityChange = (): void => {
    if (document.visibilityState === "visible") trigger();
  };

  window.addEventListener("heimdall:resume", onNativeResume);
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", onVisibilityChange);
  }

  return () => {
    if (disposed) return;
    disposed = true;
    window.removeEventListener("heimdall:resume", onNativeResume);
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", onVisibilityChange);
    }
  };
}
