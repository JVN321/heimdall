#!/usr/bin/env node
/**
 * Generates the simplified Heimdall architecture diagram.
 *
 * Excalidraw JSON is verbose, so the layout lives here and both the editable
 * `.excalidraw` file and a README-friendly `.svg` are rendered from one model.
 * Run: node scripts/gen-architecture-diagram.mjs
 */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, "..", "docs", "diagrams");

const palette = {
  bg: "#08080B",
  panel: "#12121A",
  panelAlt: "#0D0D12",
  gold: "#C9A86A",
  goldBright: "#EAD6A8",
  ivory: "#F4EFE6",
  muted: "#C9C2B6",
  blue: "#9CC4F0",
  green: "#7BD3B4",
  red: "#E0716B",
  line: "rgba(201,168,106,0.55)",
};

/** x/y/w/h in diagram units; `tone` picks stroke/fill. */
const nodes = [
  // Clients
  { id: "mobile", x: 60, y: 90, w: 250, h: 92, icon: "📱", title: "Mobile app", sub: "Capacitor WebView · shell + 3 MFEs", tone: "gold" },
  { id: "web", x: 340, y: 90, w: 250, h: 92, icon: "🌐", title: "Web PWA", sub: "shell + loyalty / shows / limits", tone: "gold" },

  // Edge
  { id: "bffweb", x: 60, y: 270, w: 250, h: 96, icon: "⚡", title: "bff-web :4001", sub: "GraphQL · cookie + bearer · CORS", tone: "blue" },
  { id: "bffmobile", x: 340, y: 270, w: 250, h: 96, icon: "📡", title: "bff-mobile :4002", sub: "REST · OpenAPI 3.1 · ETag", tone: "blue" },
  { id: "sse", x: 620, y: 270, w: 200, h: 96, icon: "📶", title: "SSE :4010", sub: "live fan-out", tone: "blue" },

  // Data
  { id: "pg", x: 60, y: 470, w: 250, h: 96, icon: "🗄️", title: "Postgres", sub: "source of truth + outbox", tone: "green" },
  { id: "cdc", x: 340, y: 470, w: 250, h: 96, icon: "🔄", title: "Debezium", sub: "logical replication", tone: "green" },
  { id: "rp", x: 620, y: 470, w: 200, h: 96, icon: "🚌", title: "Redpanda", sub: "domain.*.v1 topics", tone: "green" },
  { id: "workers", x: 620, y: 650, w: 200, h: 96, icon: "⚙️", title: "Workers", sub: "idempotent consumers", tone: "green" },
  { id: "mongo", x: 60, y: 650, w: 250, h: 96, icon: "🍃", title: "Mongo", sub: "read projections", tone: "green" },
  { id: "valkey", x: 340, y: 650, w: 250, h: 96, icon: "🔴", title: "Valkey", sub: "cache + rate limits", tone: "green" },
  { id: "legacy", x: 340, y: 830, w: 250, h: 96, icon: "🏛️", title: "Legacy SOAP", sub: "JAX-WS · ACL adapter", tone: "muted" },

  // Observability
  { id: "otel", x: 620, y: 830, w: 200, h: 96, icon: "📊", title: "otel-lgtm", sub: "traces · metrics · logs", tone: "muted" },
];

const edges = [
  { from: "mobile", to: "bffweb", label: "GraphQL + bearer" },
  { from: "web", to: "bffweb", label: "GraphQL + cookie" },
  { from: "mobile", to: "sse", label: "SSE" },
  { from: "bffweb", to: "pg", label: "Drizzle tx" },
  { from: "bffmobile", to: "pg", label: "Drizzle tx" },
  { from: "pg", to: "cdc", label: "outbox → WAL" },
  { from: "cdc", to: "rp", label: "events" },
  { from: "rp", to: "workers", label: "consume" },
  { from: "workers", to: "sse", label: "fan-out" },
  { from: "workers", to: "mongo", label: "project" },
  { from: "workers", to: "valkey", label: "invalidate" },
  { from: "bffweb", to: "legacy", label: "payment ACL", dashed: true },
  { from: "workers", to: "otel", label: "OTLP", dashed: true },
];

const TONES = {
  gold: { stroke: palette.gold, fill: "#1A1710", label: palette.goldBright },
  blue: { stroke: palette.blue, fill: "#101820", label: palette.ivory },
  green: { stroke: palette.green, fill: "#0F1A18", label: palette.ivory },
  muted: { stroke: "#5A554E", fill: palette.panelAlt, label: palette.muted },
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
  // Pick anchor sides: vertical when columns overlap, else horizontal.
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
      strokeColor: palette.gold,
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
      strokeColor: palette.muted,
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
    strokeColor: palette.goldBright,
    backgroundColor: "transparent",
    fillStyle: "solid",
    text: "Heimdall — simplified architecture",
    originalText: "Heimdall — simplified architecture",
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
svg += `<text x="60" y="24" fill="${palette.goldBright}" font-family="Sora, sans-serif" font-size="24" font-weight="600">Heimdall — simplified architecture</text>\n`;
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
  svg += `<line x1="${sx}" y1="${sy}" x2="${ex}" y2="${ey}" stroke="${palette.gold}" stroke-width="1.5"${edge.dashed ? ' stroke-dasharray="6 5"' : ""} marker-end="url(#arrow)"/>\n`;
  svg += `<text x="${(sx + ex) / 2}" y="${(sy + ey) / 2 - 6}" fill="${palette.muted}" font-family="Manrope, sans-serif" font-size="10" text-anchor="middle">${esc(edge.label)}</text>\n`;
}
for (const node of nodes) {
  const tone = TONES[node.tone];
  svg += `<rect x="${node.x}" y="${node.y}" width="${node.w}" height="${node.h}" rx="18" fill="${tone.fill}" stroke="${tone.stroke}" stroke-width="1.5"/>\n`;
  svg += `<text x="${node.x + node.w / 2}" y="${node.y + 40}" fill="${tone.label}" font-family="Sora, sans-serif" font-size="15" font-weight="600" text-anchor="middle">${esc(node.icon)}  ${esc(node.title)}</text>\n`;
  svg += `<text x="${node.x + node.w / 2}" y="${node.y + 64}" fill="${palette.muted}" font-family="Manrope, sans-serif" font-size="11" text-anchor="middle">${esc(node.sub)}</text>\n`;
}
svg += `<defs><marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="${palette.gold}"/></marker></defs>`;
svg += `</svg>\n`;

await mkdir(OUT, { recursive: true });
await writeFile(resolve(OUT, "heimdall-architecture.excalidraw"), `${JSON.stringify(doc, null, 2)}\n`);
await writeFile(resolve(OUT, "heimdall-architecture.svg"), svg);
console.log(`[diagram] wrote ${elements.length} elements → docs/diagrams/heimdall-architecture.excalidraw + .svg`);
