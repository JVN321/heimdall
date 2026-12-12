import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { createQueryClient } from "@resort/domain";
import { bootstrapTheme } from "@resort/ui";

import { App } from "./App.js";
import { registerResume } from "./lib/resume.js";
import { globalCss } from "./shell/theme.js";

declare global {
  interface Window {
    /** Injected by the Capacitor native bridge; absent in a plain browser. */
    Capacitor?: { isNativePlatform?: () => boolean };
  }
}

/**
 * The service worker is a browser-only enhancement: the APK already ships a
 * local bundle, where a worker would only add a stale-cache failure mode.
 * Registration failures (private mode, blocked storage, insecure origins) must
 * never stop the shell from booting.
 */
function registerServiceWorker(): void {
  if (!("serviceWorker" in navigator)) return;
  if (window.Capacitor?.isNativePlatform?.() === true) return;
  try {
    void navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  } catch {
    // Some embedded webviews expose the property but throw on access.
  }
}

// Resolve light/dark before the first paint; index.html has already applied it
// inline, this keeps the DOM and the meta theme-color in sync if they drifted.
bootstrapTheme();

const container = document.getElementById("root");
if (!container) throw new Error("Missing #root element");

// One client for the shell and every federated widget: the MF2 config shares
// @tanstack/react-query as a singleton, so remotes resolve this same instance.
const queryClient = createQueryClient();

createRoot(container).render(
  <StrictMode>
    <style data-heimdall-shell="">{globalCss}</style>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);

registerServiceWorker();

// Returning to the app (APK resume event, or a browser tab becoming visible)
// makes every cached read suspect: reload it instead of showing stale balances
// or a pass that was already redeemed elsewhere.
registerResume(() => queryClient.invalidateQueries());
