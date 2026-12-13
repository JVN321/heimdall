#!/usr/bin/env node
/**
 * Generates the simplified Heimdall architecture diagram (historical renders).
 *
 * Mermaid is the canonical diagram source — `docs/diagrams/heimdall-architecture.mmd`
 * and `docs/diagrams/runtime-topology.mmd`. This script still renders the older
 * `.excalidraw` file and its README-friendly `.svg` from one model so those
 * artifacts stay in sync when the logical architecture changes.
 * Run: node scripts/gen-architecture-diagram.mjs
 */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, "..", "docs", "diagrams");

const palette = {
  bg: "#F7F5F1",
  panel: "#FFFFFF",
  panelAlt: "#F1EDE6",
  orange: "#D9480F",
  peach: "#8A3A16",
  ember: "#FBE9DF",
  white: "#14110D",
  muted: "#6D6459",
  blue: "#1D4ED8",
  green: "#0F766E",
};

/** x/y/w/h in diagram units; `tone` picks stroke/fill. */
const nodes = [
  // Clients
  { id: "mobile", x: 60, y: 90, w: 250, h: 92, icon: "MOBILE", title: "Capacitor app", sub: "Android verified · iOS target", tone: "orange" },
  { id: "web", x: 340, y: 90, w: 250, h: 92, icon: "WEB", title: "Web PWA", sub: "shell + 3 federated remotes", tone: "orange" },

  // Edge
  { id: "bffweb", x: 60, y: 270, w: 250, h: 96, icon: "BFF", title: "bff-web :4001", sub: "GraphQL · RBAC · cache", tone: "blue" },
  { id: "bffmobile", x: 340, y: 270, w: 250, h: 96, icon: "BFF", title: "bff-mobile :4002", sub: "REST/OpenAPI · staff · cage", tone: "blue" },
  { id: "sse", x: 620, y: 270, w: 200, h: 96, icon: "SSE", title: "SSE :4010", sub: "live fan-out", tone: "blue" },

  // Data
  { id: "pg", x: 60, y: 470, w: 250, h: 96, icon: "SQL", title: "Postgres 18", sub: "invariants + outbox", tone: "green" },
  { id: "cdc", x: 340, y: 470, w: 250, h: 96, icon: "CDC", title: "Debezium 3", sub: "logical replication", tone: "green" },
  { id: "rp", x: 620, y: 470, w: 200, h: 96, icon: "BUS", title: "Redpanda", sub: "domain.*.v1 topics", tone: "green" },
  { id: "workers", x: 620, y: 650, w: 200, h: 96, icon: "5x", title: "Workers", sub: "cache · Mongo · SSE · legacy · metrics", tone: "green" },
  { id: "mongo", x: 60, y: 650, w: 250, h: 96, icon: "DOC", title: "MongoDB 8", sub: "event log + audit reads", tone: "green" },
  { id: "valkey", x: 340, y: 650, w: 250, h: 96, icon: "CACHE", title: "Valkey 9", sub: "read-through cache + invalidate", tone: "green" },
  { id: "legacy", x: 340, y: 830, w: 250, h: 96, icon: "LEGACY", title: "Cage + SOAP", sub: "simulator/ingress · SOAP stub", tone: "muted" },

  // Observability
  { id: "otel", x: 620, y: 830, w: 200, h: 96, icon: "OPS", title: "otel-lgtm", sub: "traces · metrics · alerts", tone: "muted" },
];

const edges = [
  { from: "mobile", to: "bffweb", label: "bearer GraphQL" },
  { from: "web", to: "bffweb", label: "cookie GraphQL" },
  { from: "mobile", to: "bffmobile", label: "bearer REST" },
  { from: "web", to: "sse", label: "SSE" },
  { from: "bffweb", to: "pg", label: "Drizzle tx" },
  { from: "bffmobile", to: "pg", label: "Drizzle tx" },
  { from: "bffweb", to: "valkey", label: "cache", dashed: true },
  { from: "bffweb", to: "mongo", label: "audit read", dashed: true },
  { from: "pg", to: "cdc", label: "outbox → WAL" },
  { from: "cdc", to: "rp", label: "events" },
  { from: "rp", to: "workers", label: "consume" },
  { from: "workers", to: "sse", label: "fan-out" },
  { from: "workers", to: "mongo", label: "project" },
  { from: "workers", to: "valkey", label: "invalidate" },
  { from: "bffmobile", to: "legacy", label: "game-play ingress", dashed: true },
  { from: "workers", to: "legacy", label: "SOAP settle", dashed: true },
  { from: "bffweb", to: "otel", label: "OTLP", dashed: true },
  { from: "workers", to: "otel", label: "OTLP", dashed: true },
];

const TONES = {
  orange: { stroke: palette.orange, fill: "#FFF3EA", label: palette.white },
  blue: { stroke: palette.blue, fill: "#EEF3FF", label: palette.white },
  green: { stroke: palette.green, fill: "#EAF6F2", label: palette.white },
  muted: { stroke: "#9A9083", fill: palette.panelAlt, label: palette.muted },
};

let seed = 1000;
const rnd = () => {
  seed = (seed * 16807) % 2147483647;
  return seed;
};
const base = (overrides) => ({
  angle: 0,
  strokeWidth: 1.5,
  strokeStyle: "solid",
  roughness: 1,
  opacity: 100,
  groupIds: [],
  frameId: null,
  roundness: { type: 3 },
  seed: rnd(),
  version: 1,
  versionNonce: rnd(),
  isDeleted: false,
  boundElements: null,
  updated: 1,
  link: null,
  locked: false,
  ...overrides,
});

const elements = [];
for (const node of nodes) {
  const tone = TONES[node.tone];
  elements.push(
    base({
      id: `rect-${node.id}`,
      type: "rectangle",
      x: node.x,
      y: node.y,
      width: node.w,
      height: node.h,
      strokeColor: tone.stroke,
      backgroundColor: tone.fill,
      fillStyle: "solid",
    }),
    base({
      id: `text-${node.id}`,
      type: "text",
      x: node.x + 8,
      y: node.y + 12,
      width: node.w - 16,
      height: node.h - 20,
      strokeColor: tone.label,
      backgroundColor: "transparent",
      fillStyle: "solid",
      text: `${node.icon}  ${node.title}\n${node.sub}`,
      originalText: `${node.icon}  ${node.title}\n${node.sub}`,
      fontSize: 15,
      fontFamily: 2,
      textAlign: "center",
      verticalAlign: "middle",
      lineHeight: 1.35,
      autoResize: true,
      containerId: null,
    }),
  );
}

const center = (node) => ({ x: node.x + node.w / 2, y: node.y + node.h / 2 });
for (const edge of edges) {
  const from = nodes.find((n) => n.id === edge.from);
  const to = nodes.find((n) => n.id === edge.to);
  if (!from || !to) throw new Error(`missing node for ${edge.from}->${edge.to}`);
  const a = center(from);
  const b = center(to);
  const overlapsX = Math.min(from.x + from.w, to.x + to.w) > Math.max(from.x, to.x);
  let sx = a.x;
  let sy = a.y;
  let ex = b.x;
  let ey = b.y;
  if (overlapsX) {
    sy = to.y > from.y ? from.y + from.h : from.y;
    ey = to.y > from.y ? to.y : to.y + to.h;
  } else {
    sx = to.x > from.x ? from.x + from.w : from.x;
    ex = to.x > from.x ? to.x : to.x + to.w;
  }
  const midX = (sx + ex) / 2;
  const midY = (sy + ey) / 2;
  elements.push(
    base({
      id: `arrow-${edge.from}-${edge.to}`,
      type: "arrow",
      x: sx,
      y: sy,
      width: Math.abs(ex - sx),
      height: Math.abs(ey - sy),
      strokeColor: palette.orange,
      backgroundColor: "transparent",
      fillStyle: "solid",
      strokeStyle: edge.dashed ? "dashed" : "solid",
      roundness: { type: 2 },
      points: [
        [0, 0],
        [ex - sx, ey - sy],
      ],
      lastCommittedPoint: null,
      startBinding: null,
      endBinding: null,
      startArrowhead: null,
      endArrowhead: "arrow",
    }),
    base({
      id: `label-${edge.from}-${edge.to}`,
      type: "text",
      x: midX - 60,
      y: midY - 18,
      width: 120,
      height: 16,
      strokeColor: palette.peach,
      backgroundColor: "transparent",
      fillStyle: "solid",
      text: edge.label,
      originalText: edge.label,
      fontSize: 11,
      fontFamily: 2,
      textAlign: "center",
      verticalAlign: "middle",
      lineHeight: 1.2,
      autoResize: true,
      containerId: null,
    }),
  );
}

elements.push(
  base({
    id: "title",
    type: "text",
    x: 60,
    y: 0,
    width: 760,
    height: 40,
    strokeColor: palette.white,
    backgroundColor: "transparent",
    fillStyle: "solid",
    text: "Heimdall — platform architecture",
    originalText: "Heimdall — platform architecture",
    fontSize: 26,
    fontFamily: 2,
    textAlign: "left",
    verticalAlign: "middle",
    lineHeight: 1.2,
    autoResize: true,
    containerId: null,
  }),
);

const doc = {
  type: "excalidraw",
  version: 2,
  source: "https://excalidraw.com",
  elements,
  appState: { gridSize: null, viewBackgroundColor: palette.bg },
  files: {},
};

const esc = (value) =>
  String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="990" viewBox="0 0 900 990" role="img" aria-label="Heimdall simplified architecture">\n`;
svg += `<rect width="900" height="990" fill="${palette.bg}"/>\n`;
svg += `<text x="60" y="34" fill="${palette.white}" font-family="Sora, sans-serif" font-size="24" font-weight="600">Heimdall — platform architecture</text>\n`;
for (const edge of edges) {
  const from = nodes.find((n) => n.id === edge.from);
  const to = nodes.find((n) => n.id === edge.to);
  const a = center(from);
  const b = center(to);
  const overlapsX = Math.min(from.x + from.w, to.x + to.w) > Math.max(from.x, to.x);
  const sx = overlapsX ? a.x : a.x + (to.x > from.x ? from.w / 2 : -from.w / 2);
  const sy = overlapsX ? a.y + (to.y > from.y ? from.h / 2 : -from.h / 2) : a.y;
  const ex = overlapsX ? b.x : b.x - (to.x > from.x ? to.w / 2 : -to.w / 2);
  const ey = overlapsX ? b.y - (to.y > from.y ? to.h / 2 : -to.h / 2) : b.y;
  svg += `<line x1="${sx}" y1="${sy}" x2="${ex}" y2="${ey}" stroke="${palette.orange}" stroke-width="1.5"${edge.dashed ? ' stroke-dasharray="6 5"' : ""} marker-end="url(#arrow)"/>\n`;
  svg += `<text x="${(sx + ex) / 2}" y="${(sy + ey) / 2 - 6}" fill="${palette.peach}" font-family="Manrope, sans-serif" font-size="10" text-anchor="middle">${esc(edge.label)}</text>\n`;
}
for (const node of nodes) {
  const tone = TONES[node.tone];
  svg += `<rect x="${node.x}" y="${node.y}" width="${node.w}" height="${node.h}" rx="18" fill="${tone.fill}" stroke="${tone.stroke}" stroke-width="1.5"/>\n`;
  svg += `<text x="${node.x + node.w / 2}" y="${node.y + 40}" fill="${tone.label}" font-family="Sora, sans-serif" font-size="15" font-weight="600" text-anchor="middle">${esc(node.icon)}  ${esc(node.title)}</text>\n`;
  svg += `<text x="${node.x + node.w / 2}" y="${node.y + 64}" fill="${palette.muted}" font-family="Manrope, sans-serif" font-size="11" text-anchor="middle">${esc(node.sub)}</text>\n`;
}
svg += `<defs><marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="${palette.orange}"/></marker></defs>`;
svg += `</svg>\n`;

await mkdir(OUT, { recursive: true });
await writeFile(resolve(OUT, "heimdall-architecture.excalidraw"), `${JSON.stringify(doc, null, 2)}\n`);
await writeFile(resolve(OUT, "heimdall-architecture.svg"), svg);
console.log(`[diagram] wrote ${elements.length} elements → docs/diagrams/heimdall-architecture.excalidraw + .svg`);
