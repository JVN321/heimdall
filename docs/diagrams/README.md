# Diagrams

Editable [Excalidraw](https://excalidraw.com) scenes for the deck and the ADRs.

| File | What it shows |
|---|---|
| `heimdall-architecture.excalidraw` | **Simplified whole-system map**: clients (mobile + PWA), the three MFEs, both BFFs, the SSE fan-out, Postgres/outbox, Debezium → Redpanda → workers → Mongo/Valkey, legacy SOAP and OTel. Icon-labelled and editable. |
| `heimdall-architecture.svg` | Rendered preview (not editable). |
| `event-spine.excalidraw` | Write path → outbox → Debezium → Redpanda → four consumers → SSE back to the UI. The #4 / #6 / #8 demo in one picture. |
| `event-spine.svg` / `.png` | Rendered previews (not editable). |

## Open / edit

1. Go to <https://excalidraw.com> (or the Excalidraw VS Code extension).
2. **Menu → Open** → pick the `.excalidraw` file.
3. Edit, then **Export → Save to file** to write it back.

Everything is a native Excalidraw element — boxes, text, arrows — so dragging a
box keeps the composition legible. The architecture map is generated from one
model so the `.excalidraw` and `.svg` never drift.

## Regenerate

```bash
node scripts/gen-architecture-diagram.mjs   # architecture map (.excalidraw + .svg)
python3 scripts/make-diagrams.py            # event spine (.excalidraw)
```

The `.excalidraw` files are the source of truth for the deck.
