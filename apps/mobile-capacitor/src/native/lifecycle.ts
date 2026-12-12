import { App } from "@capacitor/app";
import { Capacitor, type PluginListenerHandle } from "@capacitor/core";

/** Callback the shell wires to its SSE reconnect / offline-pass refresh. */
export interface ResumeSyncOptions {
  /** Runs whenever the app comes back to the foreground. Errors are contained. */
  onResume: () => void | Promise<void>;
  /**
   * `resume` and `appStateChange` can both fire for one foreground event.
   * Collapse them: default 1500ms.
   */
  minIntervalMs?: number;
  /** Optional channel for a failed sync (defaults to console.warn). */
  onError?: (error: unknown) => void;
}

export type UnregisterResumeSync = () => Promise<void>;

/**
 * Subscribes to native foreground transitions. Returns an idempotent disposer
 * so a React effect can register/unregister without leaking listeners.
 */
export async function registerResumeSync(
  options: ResumeSyncOptions,
): Promise<UnregisterResumeSync> {
  const minIntervalMs = options.minIntervalMs ?? 1500;
  const reportError =
    options.onError ??
    ((error: unknown) => {
      console.warn("[native/lifecycle] resume sync failed", error);
    });

  let lastRunAt = 0;
  let disposed = false;

  const trigger = async (): Promise<void> => {
    const now = Date.now();
    if (disposed || now - lastRunAt < minIntervalMs) return;
    lastRunAt = now;
    try {
      await options.onResume();
    } catch (error) {
      reportError(error);
    }
  };

  const handles: PluginListenerHandle[] = [];

  if (Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("App")) {
    handles.push(
      await App.addListener("resume", () => {
        void trigger();
      }),
    );
    handles.push(
      await App.addListener("appStateChange", ({ isActive }) => {
        if (isActive) void trigger();
      }),
    );
  } else if (typeof document !== "undefined") {
    // Browser preview: the closest analogue to a native resume. Keeps the
    // shell's refresh path exercised outside the APK.
    const onVisibilityChange = (): void => {
      if (document.visibilityState === "visible") void trigger();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    handles.push({
      remove: async () => {
        document.removeEventListener("visibilitychange", onVisibilityChange);
      },
    });
  }

  return async () => {
    disposed = true;
    await Promise.all(handles.map((handle) => handle.remove()));
  };
}
