T6a: SSE hook (account-scoped filter, eventId dedupe, 5 toasts/8s, broad+root invalidation), ShellScope wiring to three remotes, offline pass drawer.
Gates: web-shell typecheck/lint/build green; dev :3000 -> 200 "<title>Resort Rewards</title>"; :4010/events -> 200 with "retry: 2000", curl -m 2 exits 28 (timeout).
Deviation: VITE_SSE_URL build-time env not wired (rspack.config.mjs outside lane); runtime override window.__RESORT_SSE_URL__ or localStorage resort.sseUrl.v1, default /events.
