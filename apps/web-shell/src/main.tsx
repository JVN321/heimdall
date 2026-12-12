import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { createQueryClient } from "@resort/domain";

import { App } from "./App.js";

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

const container = document.getElementById("root");
if (!container) throw new Error("Missing #root element");

// One client for the shell and every federated widget: the MF2 config shares
// @tanstack/react-query as a singleton, so remotes resolve this same instance.
const queryClient = createQueryClient();

createRoot(container).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);

registerServiceWorker();
