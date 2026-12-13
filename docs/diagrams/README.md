# Diagrams

**Canonical source is Mermaid.** Open the `.mmd` files in
[mermaid.live](https://mermaid.live), the Mermaid VS Code extension, or your own
renderer, and lay them out there. The graph definitions are deliberately
layout-neutral; styling is minimal.

| File | What it shows |
| --- | --- |
| [`heimdall-architecture.mmd`](./heimdall-architecture.mmd) | Logical platform: clients, shell + 3 remotes, 2 BFFs, core, Postgres/Mongo/Valkey, Debezium/Redpanda/workers/SSE, ops, legacy. |
| [`runtime-topology.mmd`](./runtime-topology.mmd) | The actual local runtime: `pnpm stack:up` starts Docker infrastructure and seven host processes. Shows ports, optional observe profile, and the bootstrap/CDC jobs. |

**Runtime note**

- Docker runs **stateful infrastructure only** (Postgres, Mongo, Valkey,
  Redpanda, Debezium, optional Grafana). The apps run on the host with
  `tsx`/Rspack for hot reload. No app image is built.
- `pnpm stack:up` is the one command. Variants: `NO_RESET=1`, `OBSERVE=1`,
  `ONLY=bff-web,workers`.
- `workers` is single-replica locally because the SSE client set is in memory.
  Full horizontal scaling is in the production target, `docs/07-SCALING.md`.

**Legacy renders** (kept for history; not the source of truth):
`heimdall-architecture.svg`, `heimdall-architecture.excalidraw`,
`event-spine.*`.
