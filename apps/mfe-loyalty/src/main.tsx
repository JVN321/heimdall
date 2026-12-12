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
    { LoyaltyWidget },
  ] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("@tanstack/react-query"),
    import("./index.js"),
  ]);

  const queryClient = new QueryClient();

  createRoot(container).render(
    createElement(
      StrictMode,
      null,
      createElement(
        QueryClientProvider,
        { client: queryClient },
        createElement(LoyaltyWidget, {
          tier: "GOLD",
          points: 12_500,
          nextTierAt: 25_000,
          propertyName: "Marina Bay",
        }),
      ),
    ),
  );
})();
