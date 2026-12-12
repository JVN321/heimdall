import { useQuery } from "@tanstack/react-query";
import { AmbientBackground, useTheme } from "@resort/ui";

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
 *
 * `AmbientBackground` paints the layered CSS gradients at `z-index: 0`; app
 * content is a sibling above it. Surfaces on top are flat and opaque, so the
 * ambient layer is depth, not something cards refract.
 */
export function App() {
  const { mode } = useTheme();
  const meQuery = useQuery({
    queryKey: shellQueryKeys.me,
    queryFn: fetchMe,
    retry: false,
    staleTime: 60_000,
  });

  let content;
  if (meQuery.data) content = <Shell account={meQuery.data} />;
  else if (meQuery.isPending) content = <BootScreen />;
  else if (meQuery.isError) {
    content = (
      <BootFailure
        message={describeError(meQuery.error)}
        isRetrying={meQuery.isFetching}
        onRetry={() => {
          void meQuery.refetch();
        }}
      />
    );
  } else content = <LoginScreen />;

  return (
    <div className="hd-app-root">
      <AmbientBackground theme={mode} />
      <div className="hd-app-layer">{content}</div>
    </div>
  );
}
