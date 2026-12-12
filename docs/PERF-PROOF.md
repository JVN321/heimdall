# k6 smoke proof — web BFF read path

**Command:** `pnpm k6:smoke` (Docker `grafana/k6:0.54.0`, `--network host`)
**Scenario:** 10 VUs × 10 s; login → wallet → properties on the seeded demo.
**Result:** ✅ **120 iterations, 360 requests, 0 failed, 720/720 checks.**

| Metric | Result |
| --- | --- |
| `http_req_duration` p95 | **292.9 ms** (threshold < 800 ms) |
| average / median | 112.9 ms / 87.5 ms |
| max | 425.7 ms |
| `http_req_failed` | **0.00 %** (threshold < 1 %) |
| throughput | 35.7 req/s |
| checks | 100 % (login 200/session, wallet data, properties INR data) |

The scenario is a **smoke**, not a capacity benchmark: it proves the read path survives light
concurrency and that the cache/proxy path returns valid data. HPA/KEDA sizing remains the
architecture-note calculation in `ARCHITECTURE.md` §9, not a measured cluster test.

Script: [`perf/k6-smoke.js`](../perf/k6-smoke.js).
