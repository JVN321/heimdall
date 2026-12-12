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
    { ShowsWidget },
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

  const queryClient = new QueryClient();

  createRoot(container).render(
    createElement(
      StrictMode,
      null,
      createElement(DesignStyles),
      createElement(
        QueryClientProvider,
        { client: queryClient },
        createElement(
          "div",
          { style: { maxWidth: 1080, margin: "0 auto", padding: "24px 16px 56px" } },
          // No props: the widget resolves marina-bay and the cookie session itself.
          createElement(ShowsWidget, null),
        ),
      ),
    ),
  );
})();
