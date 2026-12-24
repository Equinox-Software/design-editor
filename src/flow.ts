// Screens, their states and the navigation between them.
//
// A screen is a root frame. Several root frames may carry the same screen id
// with different states ("Login" default, "Login" error, ...), and any layer
// may link to a screen (optionally one state of it). Everything here is pure
// data derived from the document - no DOM - so the panel, the agent and the
// MCP tools all speak the same model.

import type { DesignDoc, DesignNode, NodeLink } from "./model.ts";
import { cloneNode, createNode, findNode, walkNodes } from "./model.ts";

export const DEFAULT_STATE = "default";

/** Screen id of a root frame: its explicit id, else its name. */
export function screenIdOf(frame: DesignNode): string {
  return frame.screen?.id?.trim() || frame.name.trim() || "Untitled";
}

/** State of a root frame: explicit, else "default". */
export function screenStateOf(frame: DesignNode): string {
  return frame.screen?.state?.trim() || DEFAULT_STATE;
}

/** Normalized link, or null when the node has none (or an empty target). */
export function linkOf(node: DesignNode): NodeLink | null {
  const screen = node.link?.screen.trim();
  if (!screen) return null;
  const state = node.link?.state?.trim();
  return state ? { screen, state } : { screen };
}

export interface FlowState {
  name: string;
  /** Frames showing this state, in document order. */
  frameIds: string[];
}

export interface FlowEdge {
  /** Screen ids: where the link is and where it goes. */
  from: string;
  to: string;
  /** State of the source frame the link lives on. */
  fromState: string;
  /** Requested state of the target, when the link names one. */
  toState?: string;
  /** The layer carrying the link. */
  nodeId: string;
  nodeName: string;
  /** Screen / ... / layer names. */
  path: string[];
}

export interface FlowScreen {
  id: string;
  /** Root frames of this screen, in document order. */
  frames: string[];
  states: FlowState[];
  start: boolean;
  outgoing: FlowEdge[];
  incoming: FlowEdge[];
}

export interface FlowIssue {
  severity: "error" | "warning";
  message: string;
  nodeId?: string;
  screen?: string;
}

export interface FlowReport {
  screens: FlowScreen[];
  edges: FlowEdge[];
  issues: FlowIssue[];
  /** The entry screen id, when exactly one is marked (or the first one). */
  start: string | null;
}

/**
 * Reads the whole flow: groups root frames into screens by id, collects the
 * links of every layer as edges, and reports dangling links, unknown target
 * states, missing or duplicated starts and screens unreachable from the start.
 */
export function readFlow(doc: DesignDoc): FlowReport {
  const screens = new Map<string, FlowScreen>();
  const frameScreen = new Map<string, FlowScreen>();

  for (const frame of doc.root) {
    if (frame.type !== "frame") continue;
    const id = screenIdOf(frame);
    let screen = screens.get(id);
    if (!screen) {
      screen = { id, frames: [], states: [], start: false, outgoing: [], incoming: [] };
      screens.set(id, screen);
    }
    screen.frames.push(frame.id);
    frameScreen.set(frame.id, screen);
    if (frame.screen?.start) screen.start = true;
    const stateName = screenStateOf(frame);
    let state = screen.states.find((candidate) => candidate.name === stateName);
    if (!state) {
      state = { name: stateName, frameIds: [] };
      screen.states.push(state);
    }
    state.frameIds.push(frame.id);
  }

  // Every node knows its screen and the path that reaches it.
  const nodeScreen = new Map<string, FlowScreen>();
  const nodeState = new Map<string, string>();
  const nodePath = new Map<string, string[]>();
  for (const frame of doc.root) {
    if (frame.type !== "frame") continue;
    const screen = frameScreen.get(frame.id)!;
    const stateName = screenStateOf(frame);
    const visit = (nodes: DesignNode[], trail: string[]): void => {
      for (const node of nodes) {
        const next = [...trail, node.name];
        nodeScreen.set(node.id, screen);
        nodeState.set(node.id, stateName);
        nodePath.set(node.id, next);
        visit(node.children, next);
      }
    };
    visit([frame], []);
  }

  const edges: FlowEdge[] = [];
  const looseLinks: DesignNode[] = [];
  walkNodes(doc.root, (node) => {
    const link = linkOf(node);
    if (!link) return;
    const screen = nodeScreen.get(node.id);
    if (!screen) {
      looseLinks.push(node);
      return;
    }
    const edge: FlowEdge = {
      from: screen.id,
      to: link.screen,
      fromState: nodeState.get(node.id) ?? DEFAULT_STATE,
      ...(link.state ? { toState: link.state } : {}),
      nodeId: node.id,
      nodeName: node.name,
      path: nodePath.get(node.id) ?? [node.name],
    };
    edges.push(edge);
    screen.outgoing.push(edge);
    screens.get(link.screen)?.incoming.push(edge);
  });

  const starts = [...screens.values()].filter((screen) => screen.start);
  const start = starts[0]?.id ?? null;

  const issues: FlowIssue[] = [];
  const seen = new Set<string>();
  const report = (issue: FlowIssue): void => {
    const key = `${issue.severity}|${issue.message}|${issue.nodeId ?? ""}`;
    if (seen.has(key)) return;
    seen.add(key);
    issues.push(issue);
  };

  if (starts.length > 1) {
    report({
      severity: "warning",
      message: `${starts.length} screens are marked as the start (${starts.map((screen) => screen.id).join(", ")}) - the first one wins`,
    });
  }
  if (screens.size > 1 && starts.length === 0) {
    report({ severity: "warning", message: "No start screen - mark one with `start` so the flow has an entry point" });
  }
  for (const node of looseLinks) {
    report({
      severity: "warning",
      message: `"${node.name}" links to "${linkOf(node)!.screen}" but sits outside any screen frame - the link is ignored`,
      nodeId: node.id,
    });
  }

  for (const edge of edges) {
    const target = screens.get(edge.to);
    const where = edge.path.join(" / ");
    if (!target) {
      report({
        severity: "error",
        message: `"${edge.nodeName}" links to screen "${edge.to}", which does not exist`,
        nodeId: edge.nodeId,
        screen: edge.from,
      });
      continue;
    }
    if (edge.toState && !target.states.some((state) => state.name === edge.toState)) {
      report({
        severity: "warning",
        message: `"${edge.nodeName}" goes to ${edge.to} state "${edge.toState}", but ${edge.to} only has ${target.states.map((state) => state.name).join(", ")} (${where})`,
        nodeId: edge.nodeId,
        screen: edge.from,
      });
    }
  }

  if (start) {
    const reached = new Set<string>([start]);
    const queue = [start];
    while (queue.length > 0) {
      const current = queue.shift()!;
      for (const edge of screens.get(current)?.outgoing ?? []) {
        if (!screens.has(edge.to) || reached.has(edge.to)) continue;
        reached.add(edge.to);
        queue.push(edge.to);
      }
    }
    for (const screen of screens.values()) {
      if (reached.has(screen.id)) continue;
      report({
        severity: "warning",
        message: `Screen "${screen.id}" is unreachable from the start screen "${start}"`,
        screen: screen.id,
      });
    }
  }

  return { screens: [...screens.values()], edges, issues, start };
}

/** The frame showing a screen (in a given state, or its first state). */
export function findScreenFrame(doc: DesignDoc, screen: string, state?: string): DesignNode | null {
  let fallback: DesignNode | null = null;
  for (const frame of doc.root) {
    if (screenIdOf(frame) !== screen) continue;
    if (state !== undefined && screenStateOf(frame) === state) return frame;
    fallback ??= frame;
  }
  return fallback;
}

/** The root frame containing a node, or null for loose root layers. */
export function rootFrameOf(doc: DesignDoc, id: string): DesignNode | null {
  for (const frame of doc.root) {
    if (frame.type !== "frame") continue;
    let found = false;
    walkNodes([frame], (node) => {
      if (node.id === id) found = true;
    });
    if (found) return frame;
  }
  return null;
}

/** The screen a node belongs to: its root frame's id, or null for loose layers. */
export function screenOfNode(doc: DesignDoc, id: string): string | null {
  const frame = rootFrameOf(doc, id);
  return frame ? screenIdOf(frame) : null;
}

// ---------------------------------------------------------------- editing

/** Adds an empty screen right of the design; null when the name is taken. */
export function addScreen(doc: DesignDoc, name = ""): DesignNode | null {
  const taken = new Set(readFlow(doc).screens.map((screen) => screen.id));
  let id = name.trim();
  if (taken.has(id)) return null;
  for (let number = taken.size + 1; !id; number++) {
    if (!taken.has(`Screen ${number}`)) id = `Screen ${number}`;
  }
  const last = doc.root[doc.root.length - 1];
  const frame = createNode("frame", {
    name: id,
    x: last ? Math.max(...doc.root.map((node) => node.x + node.w)) + 40 : 80,
    y: last ? last.y : 80,
    w: 375,
    h: 640,
  });
  doc.root.push(frame);
  return frame;
}

/** Copies a root frame as another state of its screen; null when the state exists. */
export function addScreenState(doc: DesignDoc, frameId: string, state: string): DesignNode | null {
  const source = findNode(doc.root, frameId);
  if (!source || !doc.root.includes(source)) return null;
  const id = screenIdOf(source);
  const frames = doc.root.filter((frame) => frame.type === "frame" && screenIdOf(frame) === id);
  if (frames.some((frame) => screenStateOf(frame) === state)) return null;
  const copy = cloneNode(source);
  copy.screen = { id, state };
  copy.name = `${source.name} (${state})`;
  copy.x = Math.max(...frames.map((frame) => frame.x + frame.w)) + 24;
  copy.y = source.y;
  doc.root.push(copy);
  return copy;
}

// ---------------------------------------------------------------- exports

/** Mermaid flowchart of the screens, their states and the links between them. */
export function flowToMermaid(report: FlowReport): string {
  const index = new Map(report.screens.map((screen, i) => [screen.id, `s${i}`]));
  const quote = (value: string): string => value.replace(/"/g, "'");
  const lines = ["flowchart LR"];
  for (const screen of report.screens) {
    const id = index.get(screen.id)!;
    const label = `${screen.start ? "▶ " : ""}${quote(screen.id)}${screen.states.length > 1 ? `<br/>${quote(screen.states.map((state) => state.name).join(" · "))}` : ""}`;
    lines.push(`  ${id}["${label}"]`);
  }
  for (const edge of report.edges) {
    const from = index.get(edge.from);
    const to = index.get(edge.to) ?? `missing${index.size}`;
    const label = `${quote(edge.nodeName)}${edge.toState ? ` → ${quote(edge.toState)}` : ""}`;
    lines.push(`  ${from} -->|"${label}"| ${to}`);
  }
  return lines.join("\n");
}

/** The flow as plain JSON - for a backend, a router skeleton or a diff. */
export function flowToJson(report: FlowReport): {
  start: string | null;
  screens: Array<{ id: string; start: boolean; states: Array<{ name: string; frames: string[] }> }>;
  links: Array<{ from: string; to: string; state?: string; layer: string; path: string[] }>;
} {
  return {
    start: report.start,
    screens: report.screens.map((screen) => ({
      id: screen.id,
      start: screen.start,
      states: screen.states.map((state) => ({ name: state.name, frames: state.frameIds })),
    })),
    links: report.edges.map((edge) => ({
      from: edge.from,
      to: edge.to,
      ...(edge.toState ? { state: edge.toState } : {}),
      layer: edge.nodeName,
      path: edge.path,
    })),
  };
}

// ---------------------------------------------------------------- graph layout

export const FLOW_NODE_W = 156;
export const FLOW_NODE_H = 56;
const GAP_X = 72;
const GAP_Y = 24;
const PAD = 20;

export interface FlowNodeBox {
  screen: FlowScreen;
  level: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface FlowEdgePath {
  edge: FlowEdge;
  from: FlowNodeBox;
  to: FlowNodeBox;
  /** Cubic bezier in SVG coordinates. */
  d: string;
  self: boolean;
  labelX: number;
  labelY: number;
}

export interface FlowGraph {
  nodes: FlowNodeBox[];
  edges: FlowEdgePath[];
  width: number;
  height: number;
}

/**
 * Layered left-to-right layout: BFS levels from the start screen (or the
 * first one), unreachable screens parked in one extra column. Deterministic,
 * so the graph does not jump between renders.
 */
export function layoutFlow(report: FlowReport): FlowGraph {
  const levels = new Map<string, number>();
  const order = report.screens.map((screen) => screen.id);
  const seed = report.start ?? order[0];
  if (seed !== undefined) {
    levels.set(seed, 0);
    const queue = [seed];
    while (queue.length > 0) {
      const current = queue.shift()!;
      const level = levels.get(current)!;
      const screen = report.screens.find((candidate) => candidate.id === current);
      for (const edge of screen?.outgoing ?? []) {
        if (levels.has(edge.to)) continue;
        levels.set(edge.to, level + 1);
        queue.push(edge.to);
      }
    }
  }
  const maxLevel = Math.max(0, ...levels.values());
  for (const id of order) if (!levels.has(id)) levels.set(id, maxLevel + 1);
  const levelCount = Math.max(0, ...levels.values()) + 1;

  const columns: FlowScreen[][] = Array.from({ length: levelCount }, () => []);
  for (const screen of report.screens) columns[levels.get(screen.id)!].push(screen);
  const maxRows = Math.max(1, ...columns.map((column) => column.length));

  const nodes: FlowNodeBox[] = [];
  columns.forEach((column, level) => {
    const offsetY = ((maxRows - column.length) * (FLOW_NODE_H + GAP_Y)) / 2;
    column.forEach((screen, row) => {
      nodes.push({
        screen,
        level,
        x: PAD + level * (FLOW_NODE_W + GAP_X),
        y: PAD + offsetY + row * (FLOW_NODE_H + GAP_Y),
        w: FLOW_NODE_W,
        h: FLOW_NODE_H,
      });
    });
  });

  const byScreen = new Map(nodes.map((box) => [box.screen.id, box]));
  const edges: FlowEdgePath[] = [];
  for (const edge of report.edges) {
    const from = byScreen.get(edge.from);
    const to = byScreen.get(edge.to);
    if (!from || !to) continue;
    const self = from === to;
    let d: string;
    let labelX: number;
    let labelY: number;
    if (self) {
      const x = from.x + from.w / 2;
      d = `M ${x + 18} ${from.y} C ${x + 34} ${from.y - 36}, ${x - 34} ${from.y - 36}, ${x - 18} ${from.y}`;
      labelX = x;
      labelY = from.y - 26;
    } else if (to.level > from.level) {
      const x1 = from.x + from.w;
      const y1 = from.y + from.h / 2;
      const x2 = to.x;
      const y2 = to.y + to.h / 2;
      const mid = (x1 + x2) / 2;
      d = `M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`;
      labelX = mid;
      labelY = (y1 + y2) / 2 - 4;
    } else {
      // Back edge: leave the bottom, come back into the top.
      const x1 = from.x + from.w / 2;
      const y1 = from.y + from.h;
      const x2 = to.x + to.w / 2;
      const y2 = to.y + to.h;
      const drop = Math.max(from.y + from.h, to.y + to.h) + 36;
      d = `M ${x1} ${y1} C ${x1} ${drop}, ${x2} ${drop}, ${x2} ${y2}`;
      labelX = (x1 + x2) / 2;
      labelY = drop - 8;
    }
    edges.push({ edge, from, to, d, self, labelX, labelY });
  }

  const width = PAD * 2 + levelCount * FLOW_NODE_W + (levelCount - 1) * GAP_X;
  const height = PAD * 2 + maxRows * FLOW_NODE_H + (maxRows - 1) * GAP_Y;
  return { nodes, edges, width, height };
}

/** One-line counts for headers. */
export function flowSummary(report: FlowReport): { screens: number; states: number; edges: number; issues: number } {
  return {
    screens: report.screens.length,
    states: report.screens.reduce((sum, screen) => sum + screen.states.length, 0),
    edges: report.edges.length,
    issues: report.issues.length,
  };
}
