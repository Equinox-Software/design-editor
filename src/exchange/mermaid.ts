// A small Mermaid renderer for comments and docs: flowcharts (the syntax the
// Screens tab exports), sequence diagrams and pie charts. It outputs plain SVG
// built from escaped text only - unsupported diagram types return null, and
// the caller falls back to showing the source as a code block.
//
// graph-layout.ts places the boxes and lines of flowcharts.

import { estimateTextWidth, wrapText, type TextWidth } from "./export-image.ts";
import { layoutGraph, type GraphLink } from "./graph-layout.ts";

function escapeXml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

let diagramCounter = 0;

function svgDocument(width: number, height: number, label: string, body: string): string {
  const w = Math.max(80, Math.ceil(width));
  const h = Math.max(40, Math.ceil(height));
  return (
    `<svg class="mermaid-svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${escapeXml(label)}" xmlns="http://www.w3.org/2000/svg">` +
    `<title>${escapeXml(label)}</title>${body}</svg>`
  );
}

/** The lines of a label, broken where they get wider than `maxWidth`. */
function labelLines(label: string, maxWidth = 0, size = 12, textWidth: TextWidth = estimateTextWidth): string[] {
  return label.split(/<br\s*\/?>/i).flatMap((line) => wrapText(line, maxWidth, size, 500, textWidth));
}

function textWidth(lines: string[], charWidth = 6.9): number {
  return Math.max(0, ...lines.map((line) => line.length)) * charWidth;
}

/** Centered multi-line text; y is the middle of the block. */
function drawText(lines: string[], x: number, y: number, cls: string, lineHeight = 16, anchor = "middle"): string {
  const top = y - ((lines.length - 1) * lineHeight) / 2;
  const spans = lines.map((line, index) => `<tspan x="${x}" y="${top + index * lineHeight}">${escapeXml(line)}</tspan>`).join("");
  return `<text class="${cls}" text-anchor="${anchor}" dominant-baseline="middle">${spans}</text>`;
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

// ------------------------------------------------------------ flowchart

type FlowShape = "rect" | "round" | "stadium" | "diamond" | "circle" | "hex";

interface FlowNode {
  id: string;
  label: string;
  shape: FlowShape;
  lines: string[];
  w: number;
  h: number;
  x: number;
  y: number;
}

interface FlowEdge {
  from: string;
  to: string;
  label: string;
  dashed: boolean;
  thick: boolean;
  arrow: boolean;
  both: boolean;
}

interface NodeRef {
  id: string;
  label: string;
  shape: FlowShape;
}

function parseNodeRef(text: string): NodeRef | null {
  const match = text.trim().match(/^([A-Za-z0-9_.-]+)\s*([\s\S]*)$/);
  if (!match) return null;
  const id = match[1];
  let rest = match[2].trim().replace(/:::[\w-]+$/, "");
  if (rest.startsWith(":::")) rest = "";
  if (rest === "") return { id, label: id, shape: "rect" };

  const pairs: Array<[string, string, FlowShape]> = [
    ["((", "))", "circle"],
    ["{{", "}}", "hex"],
    ["([", "])", "stadium"],
    ["[[", "]]", "rect"],
    ["[(", ")]", "rect"],
    ["[/", "/]", "rect"],
    ["[\\", "\\]", "rect"],
    ["[", "]", "rect"],
    ["(", ")", "round"],
    ["{", "}", "diamond"],
    [">", "]", "rect"],
  ];
  for (const [open, close, shape] of pairs) {
    if (!rest.startsWith(open) || !rest.endsWith(close) || rest.length < open.length + close.length) continue;
    let label = rest.slice(open.length, rest.length - close.length).trim();
    if (label.startsWith('"') && label.endsWith('"')) label = label.slice(1, -1);
    return { id, label: label || id, shape };
  }
  return { id, label: id, shape: "rect" };
}

/** Splits "A & B" into refs, but only outside bracket labels. */
function splitRefs(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if ("[({".includes(char)) depth += 1;
    else if ("])}".includes(char)) depth = Math.max(0, depth - 1);
    else if (char === "&" && depth === 0) {
      parts.push(text.slice(start, index));
      start = index + 1;
    }
  }
  parts.push(text.slice(start));
  return parts.map((part) => part.trim()).filter(Boolean);
}

/** Rewrites `A -- text --> B` into `A -->|text| B`. */
function normalizeEdgeLabels(line: string): string {
  return line
    .replace(/\s+--\s+([^|>]+?)\s+--(>|[ox]?)/g, (_match, label: string, end: string) => ` ${end === "" ? "---" : `--${end}`}|${label.trim()}|`)
    .replace(/\s+==\s+([^|>]+?)\s+==(>?)/g, (_match, label: string, end: string) => ` ${end ? "==>" : "==="}|${label.trim()}|`)
    .replace(/\s+-\.\s+([^|>]+?)\s+\.-(>?)/g, (_match, label: string, end: string) => ` ${end ? "-.->" : "-.-"}|${label.trim()}|`);
}

const FLOW_EDGE = /(<?(?:-{2,}>|-{2,}[ox]|-{2,}|={2,}>|={2,}|-\.->|-\.-))\s*(?:\|([^|]*)\|)?/g;

function parseFlowchart(lines: string[]): { nodes: FlowNode[]; edges: FlowEdge[]; direction: string } | null {
  const nodes = new Map<string, FlowNode>();
  const edges: FlowEdge[] = [];
  let direction = "TD";

  const register = (ref: NodeRef): FlowNode => {
    let node = nodes.get(ref.id);
    if (!node) {
      node = {
        id: ref.id,
        label: ref.label,
        shape: ref.shape,
        lines: [],
        w: 0,
        h: 0,
        x: 0,
        y: 0,
      };
      nodes.set(ref.id, node);
    } else if (node.label === node.id && ref.label !== ref.id) {
      node.label = ref.label;
      node.shape = ref.shape;
    }
    return node;
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (line === "" || line.startsWith("%%")) continue;
    const head = line.split(/\s+/, 1)[0];
    if (head === "flowchart" || head === "graph") {
      const dir = line.split(/\s+/)[1];
      if (dir) direction = dir.toUpperCase();
      continue;
    }
    if (head === "direction") {
      direction = (line.split(/\s+/)[1] ?? direction).toUpperCase();
      continue;
    }
    if (head === "subgraph" || line === "end" || /^(classDef|class|style|linkStyle|click|accTitle|accDescr)\b/.test(line)) continue;

    const cleaned = normalizeEdgeLabels(line);
    const tokens: Array<{ kind: "refs"; refs: NodeRef[] } | { kind: "edge"; edge: Omit<FlowEdge, "from" | "to"> }> = [];
    let cursor = 0;
    FLOW_EDGE.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = FLOW_EDGE.exec(cleaned))) {
      const refsText = cleaned.slice(cursor, match.index).trim();
      if (refsText) {
        const refs = splitRefs(refsText)
          .map(parseNodeRef)
          .filter((ref): ref is NodeRef => ref !== null);
        if (refs.length > 0) tokens.push({ kind: "refs", refs });
      }
      cursor = FLOW_EDGE.lastIndex;
      const op = match[1];
      tokens.push({
        kind: "edge",
        edge: {
          label: (match[2] ?? "").trim().replace(/^"(.*)"$/, "$1"),
          dashed: op.includes("."),
          thick: op.includes("="),
          arrow: /[>ox]$/.test(op),
          both: op.startsWith("<"),
        },
      });
    }
    const tail = cleaned.slice(cursor).trim();
    if (tail) {
      const refs = splitRefs(tail)
        .map(parseNodeRef)
        .filter((ref): ref is NodeRef => ref !== null);
      if (refs.length > 0) tokens.push({ kind: "refs", refs });
    }

    for (const token of tokens) {
      if (token.kind === "refs") for (const ref of token.refs) register(ref);
    }
    for (let index = 0; index < tokens.length; index += 1) {
      const token = tokens[index];
      if (token.kind !== "edge") continue;
      const previous = tokens[index - 1];
      const next = tokens[index + 1];
      if (previous?.kind !== "refs" || next?.kind !== "refs") continue;
      for (const from of previous.refs) {
        for (const to of next.refs) edges.push({ from: from.id, to: to.id, ...token.edge });
      }
    }
  }

  return nodes.size > 0 ? { nodes: [...nodes.values()], edges, direction } : null;
}

function sizeFlowNode(node: FlowNode, textWidth: TextWidth): void {
  node.lines = labelLines(node.label, 190, 12, textWidth);
  const width = Math.max(...node.lines.map((line) => textWidth(line, 12, 500))) + 32;
  const height = node.lines.length * 16 + 18;
  if (node.shape === "diamond") {
    node.w = width * 1.3 + 16;
    node.h = height + 28;
  } else if (node.shape === "circle") {
    const diameter = Math.max(width, height) + 10;
    node.w = diameter;
    node.h = diameter;
  } else {
    node.w = Math.max(54, width);
    node.h = Math.max(34, height);
  }
}

function drawFlowNode(node: FlowNode): string {
  const { x, y, w, h } = node;
  const cx = x + w / 2;
  const cy = y + h / 2;
  let shape: string;
  if (node.shape === "diamond") {
    shape = `<polygon class="mm-shape" points="${round(cx)},${round(y)} ${round(x + w)},${round(cy)} ${round(cx)},${round(y + h)} ${round(x)},${round(cy)}" />`;
  } else if (node.shape === "circle") {
    shape = `<circle class="mm-shape" cx="${round(cx)}" cy="${round(cy)}" r="${round(Math.min(w, h) / 2)}" />`;
  } else if (node.shape === "hex") {
    const inset = Math.min(18, w / 4);
    shape = `<polygon class="mm-shape" points="${round(x + inset)},${round(y)} ${round(x + w - inset)},${round(y)} ${round(x + w)},${round(cy)} ${round(x + w - inset)},${round(y + h)} ${round(x + inset)},${round(y + h)} ${round(x)},${round(cy)}" />`;
  } else {
    const radius = node.shape === "stadium" ? h / 2 : node.shape === "round" ? 14 : 8;
    shape = `<rect class="mm-shape" x="${round(x)}" y="${round(y)}" width="${round(w)}" height="${round(h)}" rx="${round(radius)}" />`;
  }
  return `<g class="mm-node mm-${node.shape}">${shape}${drawText(node.lines, cx, cy, "mm-label")}</g>`;
}

interface FlowRoute extends GraphLink {
  edge: FlowEdge;
  lines: Array<{ line: string; isCondition: boolean }>;
}

/** One line for edges between the same nodes, with all their labels on it. */
function flowRoutes(edges: FlowEdge[], textWidth: TextWidth): FlowRoute[] {
  const merged = new Map<string, FlowEdge>();
  for (const edge of edges) {
    const isLoop = edge.from === edge.to;
    const key = JSON.stringify(isLoop ? [edge.from] : [edge.from, edge.to, edge.dashed, edge.thick, edge.arrow, edge.both]);
    const known = merged.get(key);
    if (known) known.label = [...new Set([known.label, edge.label].filter(Boolean))].join("<br>");
    else merged.set(key, { ...edge });
  }
  return [...merged.values()].map((edge) => {
    const lines = edge.label
      ? labelLines(edge.label).flatMap((text) => labelLines(text, 150, 11, textWidth).map((line) => ({ line, isCondition: text.startsWith("when ") })))
      : [];
    return {
      edge,
      lines,
      from: edge.from,
      to: edge.to,
      label: lines.length > 0 ? { w: Math.max(...lines.map(({ line }) => textWidth(line, 11, 400))) + 18, h: lines.length * 14 + 6 } : null,
    };
  });
}

function drawFlowchart(
  nodes: FlowNode[],
  edges: FlowEdge[],
  direction: string,
  arrowId: string,
  textWidth: TextWidth,
): { width: number; height: number; body: string } {
  for (const node of nodes) sizeFlowNode(node, textWidth);
  const { width, height, links } = layoutGraph(nodes, flowRoutes(edges, textWidth), direction);
  const lines = links.map(({ link: { edge }, path }) => {
    const classes = ["mm-edge", edge.dashed ? "mm-dashed" : "", edge.thick ? "mm-thick" : ""].filter(Boolean).join(" ");
    return `<path class="${classes}" d="${path}"${edge.both ? ` marker-start="url(#${arrowId})"` : ""}${edge.arrow ? ` marker-end="url(#${arrowId})"` : ""} />`;
  });
  const labels = links.map(({ link, label }) => {
    if (!label) return "";
    const { w, h } = link.label!;
    const text = link.lines.map(({ line, isCondition }, index) =>
      drawText([line], round(label.x), round(label.y + (index - (link.lines.length - 1) / 2) * 14), isCondition ? "mm-edge-text mm-when" : "mm-edge-text"),
    );
    return `<g class="mm-edge-label"><rect x="${round(label.x - w / 2)}" y="${round(label.y - h / 2)}" width="${round(w)}" height="${round(h)}" rx="7" />${text.join("")}</g>`;
  });
  return { width, height, body: `${lines.join("")}${labels.join("")}${nodes.map(drawFlowNode).join("")}` };
}

function renderFlowchart(source: string, textWidth: TextWidth): string | null {
  const parsed = parseFlowchart(source.split("\n"));
  if (!parsed) return null;
  const arrowId = `mm-arrow-${++diagramCounter}`;
  const defs = `<defs><marker id="${arrowId}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="mm-arrow-head" d="M 0 0 L 10 5 L 0 10 z" /></marker></defs>`;
  const { width, height, body } = drawFlowchart(parsed.nodes, parsed.edges, parsed.direction, arrowId, textWidth);
  return svgDocument(width, height, "Mermaid flowchart", defs + body);
}

// ------------------------------------------------------------ sequence diagram

type SeqArrow = "filled" | "open" | "cross" | "async";

type SeqItem =
  | { kind: "message"; from: string; to: string; text: string; dashed: boolean; arrow: SeqArrow; y: number }
  | { kind: "note"; over: string[]; side: "over" | "left" | "right"; text: string; y: number; h: number }
  | { kind: "open"; label: string }
  | { kind: "else"; label: string }
  | { kind: "close" };

interface SeqFrame {
  label: string;
  startY: number;
  endY: number;
  sections: Array<{ label: string; y: number }>;
}

function parseSequence(source: string): { participants: Map<string, string>; items: SeqItem[]; title: string } | null {
  const participants = new Map<string, string>();
  const items: SeqItem[] = [];
  let title = "";
  const ensure = (id: string): string => id.trim();
  const register = (id: string, label?: string): void => {
    if (!participants.has(id)) participants.set(id, label ?? id);
    else if (label) participants.set(id, label);
  };

  for (const raw of source.split("\n").slice(1)) {
    const line = raw.trim();
    if (line === "" || line.startsWith("%%")) continue;
    if (line.startsWith("title ")) {
      title = line.slice("title ".length).trim();
      continue;
    }
    if (/^(autonumber|activate|deactivate|destroy)\b/.test(line)) continue;
    const participant = line.match(/^(?:participant|actor)\s+(\S+)(?:\s+as\s+(.+))?$/);
    if (participant) {
      register(ensure(participant[1]), participant[2]?.trim());
      continue;
    }
    const note = line.match(/^[Nn]ote\s+(over|left of|right of)\s+([^:]+):\s*(.*)$/);
    if (note) {
      const ids = note[2]
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean);
      for (const id of ids) register(ensure(id));
      items.push({
        kind: "note",
        over: ids,
        side: note[1] === "over" ? "over" : note[1] === "left of" ? "left" : "right",
        text: note[3],
        y: 0,
        h: 0,
      });
      continue;
    }
    const message = line.match(/^(\S+?)\s*(-->>|->>|-->|->|--x|-x|--\)|-\))\s*[+-]?\s*(\S+?)\s*:\s*(.*)$/);
    if (message) {
      const from = ensure(message[1]);
      const to = ensure(message[3]);
      register(from);
      register(to);
      const op = message[2];
      items.push({
        kind: "message",
        from,
        to,
        text: message[4],
        dashed: op.startsWith("--"),
        arrow: op.endsWith(">>") ? "filled" : op.endsWith("x") ? "cross" : op.endsWith(")") ? "async" : "open",
        y: 0,
      });
      continue;
    }
    const block = line.match(/^(loop|alt|opt|par|critical|break|rect)\b\s*(.*)$/);
    if (block) {
      items.push({ kind: "open", label: block[2] ? `${block[1]} ${block[2]}` : block[1] });
      continue;
    }
    if (line.startsWith("else")) {
      items.push({ kind: "else", label: line.slice(4).trim() });
      continue;
    }
    if (line === "end") {
      items.push({ kind: "close" });
      continue;
    }
  }

  return participants.size > 0 ? { participants, items, title } : null;
}

function renderSequence(source: string): string | null {
  const parsed = parseSequence(source);
  if (!parsed) return null;
  const { participants, items, title } = parsed;
  const ids = [...participants.keys()];

  const widths = new Map<string, number>();
  for (const id of ids) {
    const label = participants.get(id)!;
    widths.set(id, Math.max(84, textWidth(labelLines(label)) + 28));
  }
  const columns = new Map<string, number>();
  let left = 0;
  for (const id of ids) {
    const width = widths.get(id)!;
    columns.set(id, left + width / 2);
    left += width;
  }
  const contentWidth = left;
  const minX = Math.min(...ids.map((id) => columns.get(id)!));
  const maxX = Math.max(...ids.map((id) => columns.get(id)!));

  let y = title ? 44 : 18;
  const headerY = y;
  y += 34;
  const frames: SeqFrame[] = [];
  const stack: SeqFrame[] = [];

  for (const item of items) {
    if (item.kind === "message") {
      item.y = y;
      y += 34;
    } else if (item.kind === "note") {
      item.h = labelLines(item.text).length * 15 + 16;
      item.y = y;
      y += item.h + 8;
    } else if (item.kind === "open") {
      const frame: SeqFrame = { label: item.label, startY: y, endY: 0, sections: [] };
      stack.push(frame);
      y += 20;
    } else if (item.kind === "else") {
      const frame = stack[stack.length - 1];
      if (frame) {
        frame.sections.push({ label: item.label || "else", y });
        y += 18;
      }
    } else if (item.kind === "close" && stack.length > 0) {
      const frame = stack.pop()!;
      frame.endY = y + 2;
      frames.push(frame);
      y += 10;
    }
  }
  for (const frame of stack) {
    frame.endY = y + 2;
    frames.push(frame);
  }

  const height = y + 12;
  const offsetX = 16;
  const offsetY = title ? 30 : 0;

  const frameParts = frames.map((frame) => {
    const top = frame.startY + offsetY;
    const bottom = frame.endY + offsetY;
    const frameLeft = minX - 34 + offsetX;
    const frameWidth = maxX - minX + 68;
    const sections = frame.sections.map(
      (entry) =>
        `<line class="mm-frame-divider" x1="${round(frameLeft)}" y1="${round(entry.y + offsetY)}" x2="${round(frameLeft + frameWidth)}" y2="${round(entry.y + offsetY)}" />` +
        `<text class="mm-frame-label" x="${round(frameLeft + 6)}" y="${round(entry.y + offsetY + 12)}">${escapeXml(entry.label)}</text>`,
    );
    return (
      `<g class="mm-frame"><rect x="${round(frameLeft)}" y="${round(top)}" width="${round(frameWidth)}" height="${round(bottom - top)}" rx="4" />` +
      `<text class="mm-frame-label" x="${round(frameLeft + 6)}" y="${round(top + 12)}">${escapeXml(frame.label)}</text>${sections.join("")}</g>`
    );
  });

  const lifelines = ids
    .map((id) => {
      const x = columns.get(id)! + offsetX;
      return `<line class="mm-lifeline" x1="${round(x)}" y1="${round(headerY + 26 + offsetY)}" x2="${round(x)}" y2="${round(height - 12)}" />`;
    })
    .join("");

  const heads = ids
    .map((id) => {
      const x = columns.get(id)! + offsetX;
      const width = widths.get(id)!;
      return (
        `<g class="mm-participant"><rect x="${round(x - width / 2)}" y="${round(headerY + offsetY)}" width="${round(width)}" height="26" rx="5" />` +
        drawText(labelLines(participants.get(id)!), x, headerY + 13 + offsetY, "mm-participant-label") +
        `</g>`
      );
    })
    .join("");

  const arrowId = `mm-seq-arrow-${++diagramCounter}`;
  const defs =
    `<defs><marker id="${arrowId}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="mm-arrow-head" d="M 0 0 L 10 5 L 0 10 z" /></marker>` +
    `<marker id="${arrowId}-open" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path class="mm-arrow-open" d="M 0 0 L 10 5 L 0 10" /></marker></defs>`;

  const parts: string[] = [];
  for (const item of items) {
    if (item.kind === "message") {
      const x1 = columns.get(item.from)! + offsetX;
      const x2 = columns.get(item.to)! + offsetX;
      const lineY = item.y + offsetY + 16;
      const label = labelLines(item.text);
      const marker = item.arrow === "open" ? `url(#${arrowId}-open)` : `url(#${arrowId})`;
      if (item.from === item.to) {
        parts.push(
          `<path class="mm-message${item.dashed ? " mm-dashed" : ""}" d="M ${round(x1)} ${round(lineY - 8)} h 26 v 14 h -26" marker-end="${marker}" />` +
            drawText(label, x1 + 32, lineY - 6, "mm-message-label", 14, "start"),
        );
      } else {
        parts.push(
          `<line class="mm-message${item.dashed ? " mm-dashed" : ""}" x1="${round(x1)}" y1="${round(lineY)}" x2="${round(x2)}" y2="${round(lineY)}" marker-end="${marker}" />` +
            drawText(label, (x1 + x2) / 2, lineY - 8, "mm-message-label", 14),
        );
      }
    } else if (item.kind === "note") {
      const noteX = item.over.map((id) => columns.get(id) ?? 0);
      let x1: number;
      let x2: number;
      if (item.side === "over") {
        x1 = Math.min(...noteX) - 26 + offsetX;
        x2 = Math.max(...noteX) + 26 + offsetX;
      } else if (item.side === "left") {
        x2 = Math.min(...noteX) - 12 + offsetX;
        x1 = x2 - 150;
      } else {
        x1 = Math.max(...noteX) + 12 + offsetX;
        x2 = x1 + 150;
      }
      parts.push(
        `<g class="mm-note"><rect x="${round(x1)}" y="${round(item.y + offsetY)}" width="${round(x2 - x1)}" height="${round(item.h)}" rx="3" />` +
          drawText(labelLines(item.text), (x1 + x2) / 2, item.y + offsetY + item.h / 2, "mm-note-label", 15) +
          `</g>`,
      );
    }
  }

  const titlePart = title ? drawText([title], contentWidth / 2 + offsetX, 16, "mm-title", 18) : "";
  const body = `${defs}<g>${frameParts.join("")}${lifelines}${parts.join("")}${heads}</g>${titlePart}`;
  return svgDocument(contentWidth + 32, height + offsetY + 6, `Mermaid sequence diagram${title ? `: ${title}` : ""}`, body);
}

// ------------------------------------------------------------ pie chart

const PIE_COLORS = ["#4f6bf0", "#f2b84b", "#4caf7d", "#d96c4f", "#8b5cf6", "#2fa8a0", "#c85b9e", "#8a8f3a"];

function renderPie(source: string): string | null {
  let title = "";
  const slices: Array<{ label: string; value: number }> = [];
  for (const raw of source.split("\n")) {
    const line = raw.trim();
    if (line === "" || line.startsWith("%%")) continue;
    if (line.startsWith("pie")) {
      const headerTitle = line.match(/\btitle\s+(.*)$/);
      if (headerTitle) title = headerTitle[1].trim();
      continue;
    }
    if (line.startsWith("title ")) {
      title = line.slice("title ".length).trim();
      continue;
    }
    if (/^showData\b/.test(line)) continue;
    const slice = line.match(/^"([^"]*)"\s*:\s*(\d+(?:\.\d+)?)\s*$/);
    if (slice) slices.push({ label: slice[1], value: Number(slice[2]) });
  }
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);
  if (slices.length === 0 || total <= 0) return null;

  const radius = 70;
  const cx = 86;
  const top = title ? 34 : 12;
  const cy = top + radius + 6;
  const legendX = cx + radius + 32;
  const legendWidth = Math.max(...slices.map((slice) => textWidth([slice.label]) + 70));
  const width = legendX + legendWidth + 12;
  const height = Math.max(cy + radius + 16, top + slices.length * 22 + 16);

  let angle = -Math.PI / 2;
  const parts: string[] = [];
  const legend: string[] = [];
  slices.forEach((slice, index) => {
    const sweep = (slice.value / total) * Math.PI * 2;
    const color = PIE_COLORS[index % PIE_COLORS.length];
    if (sweep >= Math.PI * 2 - 0.0001) {
      parts.push(`<circle class="mm-pie-slice" cx="${cx}" cy="${round(cy)}" r="${radius}" style="fill: ${color}" />`);
    } else {
      const x1 = cx + radius * Math.cos(angle);
      const y1 = cy + radius * Math.sin(angle);
      const x2 = cx + radius * Math.cos(angle + sweep);
      const y2 = cy + radius * Math.sin(angle + sweep);
      const large = sweep > Math.PI ? 1 : 0;
      parts.push(
        `<path class="mm-pie-slice" style="fill: ${color}" d="M ${cx} ${round(cy)} L ${round(x1)} ${round(y1)} A ${radius} ${radius} 0 ${large} 1 ${round(x2)} ${round(y2)} Z" />`,
      );
    }
    angle += sweep;
    const percent = Math.round((slice.value / total) * 100);
    legend.push(
      `<g class="mm-legend"><rect x="${legendX}" y="${top + index * 22}" width="11" height="11" rx="2" style="fill: ${color}" />` +
        `<text class="mm-legend-label" x="${legendX + 17}" y="${top + index * 22 + 9}">${escapeXml(slice.label)}</text>` +
        `<text class="mm-legend-value" x="${width - 12}" y="${top + index * 22 + 9}" text-anchor="end">${percent}%</text></g>`,
    );
  });

  const titlePart = title ? drawText([title], width / 2, 16, "mm-title", 18) : "";
  return svgDocument(width, height, `Mermaid pie chart${title ? `: ${title}` : ""}`, `${titlePart}${parts.join("")}${legend.join("")}`);
}

// ------------------------------------------------------------ entry point

/** Renders Mermaid source to SVG, or null when the diagram type is unsupported. */
export function renderMermaid(source: string, textWidth: TextWidth = estimateTextWidth): string | null {
  const first = source
    .split("\n")
    .map((line) => line.trim())
    .find((line) => line !== "" && !line.startsWith("%%"));
  if (!first) return null;
  const kind = first.split(/\s+/)[0].toLowerCase();
  if (kind === "flowchart" || kind === "graph") return renderFlowchart(source, textWidth);
  if (kind === "sequencediagram") return renderSequence(source);
  if (kind === "pie") return renderPie(source);
  return null;
}
