# Diagrams

Editable [Excalidraw](https://excalidraw.com) scenes for the deck and the ADRs.

| File | What it shows |
|---|---|
| `event-spine.excalidraw` | Write path → outbox → Debezium → Redpanda → four consumers → SSE back to the UI. The #4 / #6 / #8 demo in one picture. |
| `event-spine.svg` / `.png` | Rendered previews (not editable). |

## Open / edit

1. Go to <https://excalidraw.com> (or the Excalidraw VS Code extension).
2. **Menu → Open** → pick the `.excalidraw` file.
3. Edit, then **Export → Save to file** to write it back.

Everything is a native Excalidraw element — boxes, bound text, arrows with
bindings — so dragging a box keeps the arrows attached.

## Regenerate

The scene is generated from [`scripts/make-diagrams.py`](../scripts/make-diagrams.py)
so layout changes are a diff, not a manual drag:

```bash
python3 scripts/make-diagrams.py          # writes docs/diagrams/*.excalidraw
```

Preview rendering uses the local `render_excalidraw.py` helper (see the script
header); the `.excalidraw` file is the source of truth.
