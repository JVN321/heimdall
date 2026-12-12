import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { createQueryClient } from "@resort/domain";

import { App } from "./App.js";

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
