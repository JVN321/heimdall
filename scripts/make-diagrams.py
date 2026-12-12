#!/usr/bin/env python3
"""Generate an editable .excalidraw scene for the hackathon event spine."""
import json, random, os, sys

random.seed(42)
elements = []
ARROWS = []


def seed():
    return random.randint(1, 2**31 - 1)


def base(kind, eid, x, y, w, h, stroke="#1e1e1e", bg="transparent", dashed=False):
    return {
        "type": kind,
        "id": eid,
        "x": x, "y": y, "width": w, "height": h,
        "angle": 0,
        "strokeColor": stroke,
        "backgroundColor": bg,
        "fillStyle": "solid",
        "strokeWidth": 2,
        "strokeStyle": "dashed" if dashed else "solid",
        "roughness": 1,
        "opacity": 100,
        "groupIds": [],
        "frameId": None,
        "roundness": {"type": 3} if kind == "rectangle" else None,
        "seed": seed(),
        "version": 1,
        "versionNonce": seed(),
        "isDeleted": False,
        "boundElements": [],
        "updated": 1,
        "link": None,
        "locked": False,
    }


def box(eid, x, y, w, h, label, bg, font=16):
    el = base("rectangle", eid, x, y, w, h, bg=bg)
    elements.append(el)
    lines = label.split("\n")
    tw = max(len(l) for l in lines) * font * 0.62
    th = len(lines) * font * 1.3
    text = {
        "type": "text",
        "id": f"t-{eid}",
        "x": x + (w - tw) / 2,
        "y": y + (h - th) / 2,
        "width": tw,
        "height": th,
        "angle": 0,
        "strokeColor": "#1e1e1e",
        "backgroundColor": "transparent",
        "fillStyle": "solid",
        "strokeWidth": 2,
        "strokeStyle": "solid",
        "roughness": 1,
        "opacity": 100,
        "groupIds": [],
        "frameId": None,
        "roundness": None,
        "seed": seed(),
        "version": 1,
        "versionNonce": seed(),
        "isDeleted": False,
        "boundElements": None,
        "updated": 1,
        "link": None,
        "locked": False,
        "text": label,
        "fontSize": font,
        "fontFamily": 1,
        "textAlign": "center",
        "verticalAlign": "middle",
        "containerId": None,
        "originalText": label,
        "lineHeight": 1.3,
        "baseline": round(font * 0.8),
    }
    el["boundElements"].append({"type": "text", "id": text["id"]})
    elements.append(text)
    return el


def note(eid, x, y, text, font=16, color="#495057"):
    lines = text.split("\n")
    tw = max(len(l) for l in lines) * font * 0.62
    elements.append({
        "type": "text",
        "id": eid,
        "x": x, "y": y,
        "width": tw, "height": len(lines) * font * 1.25,
        "angle": 0,
        "strokeColor": color,
        "backgroundColor": "transparent",
        "fillStyle": "solid",
        "strokeWidth": 1,
        "strokeStyle": "solid",
        "roughness": 1,
        "opacity": 100,
        "groupIds": [],
        "frameId": None,
        "roundness": None,
        "seed": seed(),
        "version": 1,
        "versionNonce": seed(),
        "isDeleted": False,
        "boundElements": None,
        "updated": 1,
        "link": None,
        "locked": False,
        "text": text,
        "fontSize": font,
        "fontFamily": 1,
        "textAlign": "left",
        "verticalAlign": "top",
        "containerId": None,
        "originalText": text,
        "lineHeight": 1.25,
        "baseline": round(font * 0.8),
    })


def arrow(eid, pts, start=None, end=None, dashed=False, color="#1e1e1e", label=None, label_xy=None, label_font=15):
    x0, y0 = pts[0]
    rel = [[px - x0, py - y0] for px, py in pts]
    xs = [p[0] for p in rel]; ys = [p[1] for p in rel]
    el = {
        "type": "arrow",
        "id": eid,
        "x": x0, "y": y0,
        "width": max(xs) - min(xs),
        "height": max(ys) - min(ys),
        "angle": 0,
        "strokeColor": color,
        "backgroundColor": "transparent",
        "fillStyle": "solid",
        "strokeWidth": 2,
        "strokeStyle": "dashed" if dashed else "solid",
        "roughness": 1,
        "opacity": 100,
        "groupIds": [],
        "frameId": None,
        "roundness": {"type": 2},
        "seed": seed(),
        "version": 1,
        "versionNonce": seed(),
        "isDeleted": False,
        "boundElements": [],
        "updated": 1,
        "link": None,
        "locked": False,
        "points": rel,
        "lastCommittedPoint": None,
        "startBinding": {"elementId": start, "focus": 0, "gap": 6} if start else None,
        "endBinding": {"elementId": end, "focus": 0, "gap": 6} if end else None,
        "startArrowhead": None,
        "endArrowhead": "arrow",
        "elbowed": False,
    }
    elements.append(el)
    if label and label_xy:
        note(f"l-{eid}", label_xy[0], label_xy[1], label, font=label_font)
    ARROWS.append((eid, start, end))
    return el


# ── layout ────────────────────────────────────────────────────────────────
BLUE, GREEN, YELLOW, RED, PURPLE, PINK = "#a5d8ff", "#b2f2bb", "#ffec99", "#ffc9c9", "#d0bfff", "#eebefa"

client = box("client", 60, 120, 200, 84, "Web + Expo clients", BLUE)
core = box("core", 330, 120, 190, 84, "core-api\ncommands +\ninvariants", GREEN)
pg = box("pg", 590, 120, 210, 84, "PostgreSQL 18\nrecord + outbox", YELLOW)
dbz = box("dbz", 590, 300, 210, 84, "Debezium\npgoutput", RED)
rp = box("rp", 880, 300, 230, 84, "Redpanda\ndomain.events.v1", PURPLE)
proj = box("proj", 360, 480, 180, 84, "projector", GREEN)
cinv = box("cinv", 570, 480, 180, 84, "cache invalidator", GREEN)
sse = box("sse", 780, 480, 180, 84, "sse-fanout", GREEN)
atrig = box("atrig", 990, 480, 180, 84, "agent triggers", GREEN)
mongo = box("mongo", 360, 660, 180, 84, "MongoDB 8\nread models", YELLOW)
valkey = box("valkey", 570, 660, 180, 84, "Valkey 9\ncache tags", YELLOW)
bff = box("bff", 780, 660, 180, 84, "bff-web\nSSE stream", BLUE)
agent = box("agent", 990, 660, 180, 84, "agent-service\nMCP tools", PINK)

note("title", 60, 30, "Event spine — one build, four rubric rows (#4 · #6 · #8)", font=26, color="#1e1e1e")
note("sub", 60, 66, "psql UPDATE → outbox → Debezium → Redpanda → consumers → UI, one trace end to end", font=16)

arrow("a1", [(260, 162), (330, 162)], "client", "core")
arrow("a2", [(520, 162), (590, 162)], "core", "pg", label="same tx", label_xy=(526, 132), label_font=13)
arrow("a3", [(695, 204), (695, 300)], "pg", "dbz", label="wal", label_xy=(706, 240))
arrow("a4", [(800, 342), (880, 342)], "dbz", "rp")

for eid, target, x in [("a5", proj, 450), ("a6", cinv, 660), ("a7", sse, 870), ("a8", atrig, 1080)]:
    arrow(eid, [(995, 384), (x, 480)], "rp", target["id"])

arrow("a9", [(450, 564), (450, 660)], "proj", "mongo")
arrow("a10", [(660, 564), (660, 660)], "cinv", "valkey")
arrow("a11", [(870, 564), (870, 660)], "sse", "bff")
arrow("a12", [(1080, 564), (1080, 660)], "atrig", "agent")

arrow("ret", [(870, 744), (870, 800), (160, 800), (160, 204)], "bff", "client",
      dashed=True, label="SSE push to UI — same trace, p95 < 200 ms", label_xy=(330, 808))

note("l1", 905, 252, "lag < 1 s", font=14)
note("l2", 570, 752, "hit ratio 91%", font=14)
note("l3", 60, 838, "solid = write path   ·   dashed = read path   ·   everything on one OTel trace", font=15)

scene = {
    "type": "excalidraw",
    "version": 2,
    "source": "https://excalidraw.com",
    "elements": elements,
    "appState": {"gridSize": None, "viewBackgroundColor": "#ffffff"},
    "files": {},
}

out_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "docs", "diagrams")
os.makedirs(out_dir, exist_ok=True)
path = os.path.join(out_dir, "event-spine.excalidraw")
with open(path, "w") as f:
    json.dump(scene, f, indent=2)
print(f"wrote {path}: {len(elements)} elements")
