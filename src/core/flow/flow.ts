// Screens, their states and the navigation between them.
//
// A screen is a root frame. Several root frames may carry the same screen id
// with different states ("Login" default, "Login" error, ...), and any layer
// may link to a screen (optionally one state of it). Everything here is pure
// data derived from the document - no DOM - so the panel, the agent and the
// MCP tools all speak the same model.

import { type DesignDoc, type DesignNode, type NodeLink, createNode } from "../design/model.ts";
import { cloneNode, findNode, walkNodes } from "../design/tree.ts";

export const DEFAULT_STATE = "default";

/** Screen id of a root frame: its explicit id, else its name. */
export function screenIdOf(frame: DesignNode): string {
  return frame.screen?.id?.trim() || frame.name.trim() || "Untitled";
}

/** State of a root frame: explicit, else "default". */
export function screenStateOf(frame: DesignNode): string {
  return frame.screen?.state?.trim() || DEFAULT_STATE;
}

export type Outcome = Omit<NodeLink, "or">;

/** Everywhere a layer leads, normalized; more than one place when it depends on a condition. */
export function linksOf(node: DesignNode): Outcome[] {
  if (!node.link) return [];
  return [node.link, ...(node.link.or ?? [])].flatMap((link) => {
    const screen = link.screen.trim();
    const state = link.state?.trim();
    const when = link.when?.trim();
    return screen ? [{ screen, ...(state ? { state } : {}), ...(when ? { when } : {}) }] : [];
  });
}

/** Where a layer leads first of all, or null when it has no link (or an empty target). */
export const linkOf = (node: DesignNode): Outcome | null => linksOf(node)[0] ?? null;

/** Gives a layer these outcomes instead of the ones it has. */
export function setLinks(node: DesignNode, [first, ...others]: Outcome[]): void {
  if (first) node.link = { ...first, ...(others.length > 0 ? { or: others } : {}) };
  else delete node.link;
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
  /** Condition under which it goes there. */
  when?: string;
  /** The layer carrying the link. */
  nodeId: string;
  nodeName: string;
  /** Screen / ... / layer names. */
  path: string[];
  /** Whether the layer is in the menu of a server-driven module. */
  isMenu?: boolean;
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

/** Name of the layer with the menu a server-driven module repeats on every page. */
export const NAVIGATION_LAYER = "Navigation";

/**
 * A menu that is on every page connects everything with everything. Its links
 * only tell something about screens that no other layer leads to, once each.
 */
function withoutMenuNoise(edges: FlowEdge[], start: string | null): Set<FlowEdge> {
  const shown = new Set(edges.filter((edge) => !edge.isMenu));
  const reached = new Set([start, ...[...shown].map(({ to }) => to)]);
  for (const edge of edges) {
    if (reached.has(edge.to)) continue;
    reached.add(edge.to);
    shown.add(edge);
  }
  return shown;
}

/**
 * Reads the whole flow: groups root frames into screens by id, collects the
 * links of every layer as edges, and reports dangling links, unknown target
 * states, missing or duplicated starts and screens unreachable from the start.
 */
export function readFlow(doc: DesignDoc): FlowReport {
  const screens = new Map<string, FlowScreen>();
  const frameScreen = new Map<string, FlowScreen>();
  const frameState = new Map<string, string>();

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
    frameState.set(frame.id, stateName);
    let state = screen.states.find((candidate) => candidate.name === stateName);
    if (!state) {
      state = { name: stateName, frameIds: [] };
      screen.states.push(state);
    }
    state.frameIds.push(frame.id);
  }

  const isModule = doc.jsonforms?.module !== undefined;
  const edges: FlowEdge[] = [];
  const looseLinks: DesignNode[] = [];
  const undecided: DesignNode[] = [];
  const trail: string[] = [];
  const recordLinks = (node: DesignNode, screen: FlowScreen | null, stateName: string | undefined): void => {
    const links = linksOf(node);
    if (links.length === 0) return;
    if (!screen) {
      looseLinks.push(node);
      return;
    }
    if (links.length > 1 && links.some((link) => !link.when)) undecided.push(node);
    for (const link of links) {
      const edge: FlowEdge = {
        from: screen.id,
        to: link.screen,
        fromState: stateName ?? DEFAULT_STATE,
        ...(link.state ? { toState: link.state } : {}),
        ...(link.when ? { when: link.when } : {}),
        nodeId: node.id,
        nodeName: node.name,
        path: [...trail, node.name],
        ...(isModule && trail[1] === NAVIGATION_LAYER ? { isMenu: true } : {}),
      };
      edges.push(edge);
      screen.outgoing.push(edge);
      screens.get(link.screen)?.incoming.push(edge);
    }
  };
  const visit = (node: DesignNode, screen: FlowScreen | null, stateName: string | undefined): void => {
    recordLinks(node, screen, stateName);
    trail.push(node.name);
    for (const child of node.children) visit(child, screen, stateName);
    trail.pop();
  };
  for (const root of doc.root) {
    if (root.type === "frame") visit(root, frameScreen.get(root.id)!, frameState.get(root.id));
    else visit(root, null, undefined);
  }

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

  for (const node of undecided) {
    report({ severity: "warning", message: `"${node.name}" leads to several screens, but does not say when it goes where`, nodeId: node.id });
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
    for (let head = 0; head < queue.length; head += 1) {
      const current = queue[head];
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

  const shown = withoutMenuNoise(edges, start);
  for (const screen of screens.values()) {
    screen.outgoing = screen.outgoing.filter((edge) => shown.has(edge));
    screen.incoming = screen.incoming.filter((edge) => shown.has(edge));
  }
  return { screens: [...screens.values()], edges: edges.filter((edge) => shown.has(edge)), issues, start };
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
  const last = doc.root.at(-1);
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
    const label = `${quote(edge.nodeName)}${edge.toState ? ` → ${quote(edge.toState)}` : ""}${edge.when ? `<br/>when ${quote(edge.when)}` : ""}`;
    lines.push(`  ${from} -->|"${label}"| ${to}`);
  }
  return lines.join("\n");
}

/** The flow as plain JSON - for a backend, a router skeleton or a diff. */
export function flowToJson(report: FlowReport): {
  start: string | null;
  screens: Array<{ id: string; start: boolean; states: Array<{ name: string; frames: string[] }> }>;
  links: Array<{ from: string; to: string; state?: string; when?: string; layer: string; path: string[] }>;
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
      ...(edge.when ? { when: edge.when } : {}),
      layer: edge.nodeName,
      path: edge.path,
    })),
  };
}

const flows = new WeakMap<DesignDoc, { revision: number; report: FlowReport }>();

/** The flow of an open design, read once per change and shared by everything that shows it. */
export function flowOf({ doc, docRevision }: { doc: DesignDoc; docRevision: number }): FlowReport {
  const known = flows.get(doc);
  if (known?.revision === docRevision) return known.report;
  const report = readFlow(doc);
  flows.set(doc, { revision: docRevision, report });
  return report;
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
