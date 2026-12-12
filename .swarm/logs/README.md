# Swarm logs

One file per lane + packet. Append-only. The manager consolidates these into
`docs/state/LOGBOOK.md` at every gate.

Format:

```
HH:MM | lane | packet | status | one-line note
```

Communication model: **hub-and-spoke**. Workers do not message each other; they append to
their lane log and report to the manager. The manager records decisions and relays facts in
`2026-12-12-run.md`, so every agent's next packet is based on the same written state.

Rules:
- Never edit another lane's log.
- Never rewrite history; append a correction.
- The manager owns `2026-12-12-run.md` (dispatch, gate, merge, switch events).
