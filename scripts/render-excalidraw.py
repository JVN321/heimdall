#!/usr/bin/env python3
"""Render the subset of Excalidraw elements we generate into an SVG preview."""
import json, sys, math
from xml.sax.saxutils import escape

src, out = sys.argv[1], sys.argv[2]
scene = json.load(open(src))
els = [e for e in scene["elements"] if not e.get("isDeleted")]

xs, ys = [], []
for e in els:
    if e["type"] == "arrow":
        xs += [e["x"] + px for px, _ in e["points"]]
        ys += [e["y"] + py for _, py in e["points"]]
    else:
        xs += [e["x"], e["x"] + e.get("width", 0)]
        ys += [e["y"], e["y"] + e.get("height", 0)]
pad = 50
minx, miny = min(xs) - pad, min(ys) - pad
w, h = max(xs) - minx + pad, max(ys) - miny + pad

FONT = "Virgil 3 YOFF, Virgil, Excalifont, 'Segoe Print', 'Comic Sans MS', cursive"
parts = []


def arrow_head(x1, y1, x2, y2, color, size=11):
    ang = math.atan2(y2 - y1, x2 - x1)
    a = ang + math.radians(152)
    b = ang - math.radians(152)
    p1 = (x2 + size * math.cos(a), y2 + size * math.sin(a))
    p2 = (x2 + size * math.cos(b), y2 + size * math.sin(b))
    return f'<path d="M {x2:.1f} {y2:.1f} L {p1[0]:.1f} {p1[1]:.1f} L {p2[0]:.1f} {p2[1]:.1f} Z" fill="{color}"/>'


for e in els:
    t = e["type"]
    x, y, ew, eh = e["x"], e["y"], e.get("width", 0), e.get("height", 0)
    if t == "rectangle":
        rx = 14 if e.get("roundness") else 0
        dash = ' stroke-dasharray="10 8"' if e.get("strokeStyle") == "dashed" else ""
        parts.append(
            f'<rect x="{x:.1f}" y="{y:.1f}" width="{ew:.1f}" height="{eh:.1f}" rx="{rx}" '
            f'fill="{e["backgroundColor"]}" stroke="{e["strokeColor"]}" stroke-width="{e["strokeWidth"]}"{dash}/>'
        )
    elif t == "text":
        size = e["fontSize"]
        lines = e["text"].split("\n")
        anchor = "middle" if e.get("textAlign") == "center" else "start"
        tx = x + ew / 2 if anchor == "middle" else x
        tspans = []
        for i, line in enumerate(lines):
            by = y + size * 0.85 + i * size * 1.3
            tspans.append(f'<tspan x="{tx:.1f}" y="{by:.1f}">{escape(line)}</tspan>')
        weight = ' font-weight="600"' if size >= 26 else ""
        parts.append(
            f'<text font-family="{FONT}" font-size="{size}" fill="{e["strokeColor"]}" '
            f'text-anchor="{anchor}"{weight}>{"".join(tspans)}</text>'
        )
    elif t == "arrow":
        pts = [(x + px, y + py) for px, py in e["points"]]
        d = "M " + " L ".join(f"{px:.1f} {py:.1f}" for px, py in pts)
        dash = ' stroke-dasharray="10 8"' if e.get("strokeStyle") == "dashed" else ""
        parts.append(
            f'<path d="{d}" fill="none" stroke="{e["strokeColor"]}" stroke-width="{e["strokeWidth"]}" '
            f'stroke-linecap="round" stroke-linejoin="round"{dash}/>'
        )
        parts.append(arrow_head(*pts[-2], *pts[-1], e["strokeColor"]))

svg = (
    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{minx:.0f} {miny:.0f} {w:.0f} {h:.0f}" '
    f'width="{w:.0f}" height="{h:.0f}">'
    f'<rect x="{minx:.0f}" y="{miny:.0f}" width="{w:.0f}" height="{h:.0f}" fill="#ffffff"/>'
    + "".join(parts) + "</svg>"
)
open(out, "w").write(svg)
print(f"{out}: {len(parts)} primitives, {w:.0f}x{h:.0f}")
