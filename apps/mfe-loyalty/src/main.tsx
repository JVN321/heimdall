const container = document.getElementById("root");
if (!container) throw new Error("Missing #root element");

// react / react-dom / react-query are non-eager MF2 singletons here, so the
// initial chunk must not touch them. No JSX in this file: a synchronous
// react/jsx-runtime import counts as an eager share and throws #RUNTIME-006
// before the dynamic imports below can initialise the shared scope.
void (async () => {
  const [
    { StrictMode, createElement },
    { createRoot },
    { QueryClient, QueryClientProvider },
    { DesignStyles, bootstrapTheme },
    { LoyaltyWidget },
  ] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("@tanstack/react-query"),
    import("@resort/ui"),
    import("./index.js"),
  ]);

  // Inside the shell, R1 owns the token CSS and the data-theme attribute. This
  // standalone entry has to inject both so the remote is usable on its own port.
  bootstrapTheme();

  // Standalone dev only. Inside the shell the host owns the QueryClient; the
  // widget never creates one, it just consumes the provider.
  const queryClient = new QueryClient();

  createRoot(container).render(
    createElement(
      StrictMode,
      null,
      createElement(DesignStyles),
      createElement(QueryClientProvider, { client: queryClient }, createElement(LoyaltyWidget)),
    ),
  );
})();
