import { useQuery } from "@tanstack/react-query";

import { BootFailure, BootScreen } from "./components/BootScreen.js";
import { LoginScreen } from "./components/LoginScreen.js";
import { fetchMe, shellQueryKeys } from "./lib/auth.js";
import { describeError } from "./lib/graphql.js";
import { Shell } from "./shell/Shell.js";

/**
 * Boot gate: `me` is the single source of truth for the session.
 *
 * `retry: false` is deliberate — a down BFF must settle on one error card with
 * a manual retry, never a refetch loop. A signed-in account with a failed
 * background revalidation still renders the shell, because cached account data
 * is valid until the server explicitly says otherwise.
 */
export function App() {
  const meQuery = useQuery({
    queryKey: shellQueryKeys.me,
    queryFn: fetchMe,
    retry: false,
    staleTime: 60_000,
  });

  if (meQuery.data) return <Shell account={meQuery.data} />;
  if (meQuery.isPending) return <BootScreen />;
  if (meQuery.isError) {
    return (
      <BootFailure
        message={describeError(meQuery.error)}
        isRetrying={meQuery.isFetching}
        onRetry={() => {
          void meQuery.refetch();
        }}
      />
    );
  }
  return <LoginScreen />;
}
