// Reads the navigation between the screens of a design. Everything here is pure data
// derived from the document - no DOM - so the panel, the agent and the MCP tools all
// speak the same model.

import type { DesignDoc, DesignNode } from "../design/model.ts";
import { flowIssues } from "./flow-issues.ts";
import type { FlowEdge, FlowReport, FlowScreen } from "./flow-report.ts";
import { linksOf } from "./links.ts";
import { screenIdOf, screenStateOf } from "./screens.ts";

/** Name of the layer with the menu a server-driven module repeats on every page. */
export const NAVIGATION_LAYER = "Navigation";

/**
 * A menu that is on every page connects everything with everything. Its links
 * only tell something about screens that no other layer leads to, once each.
 */
function withoutMenuNoise(edges: FlowEdge[], start: string | null): FlowEdge[] {
  const reached = new Set([start, ...edges.filter((edge) => !edge.isMenu).map(({ to }) => to)]);
  return edges.filter((edge) => {
    if (!edge.isMenu) return true;
    const isNew = !reached.has(edge.to);
    reached.add(edge.to);
    return isNew;
  });
}

/** Groups the root frames into screens by id. */
function readScreens(doc: DesignDoc): Map<string, FlowScreen> {
  const screens = new Map<string, FlowScreen>();
  for (const frame of doc.root) {
    if (frame.type !== "frame") continue;
    const id = screenIdOf(frame);
    let screen = screens.get(id);
    if (!screen) screens.set(id, (screen = { id, frames: [], states: [], start: false, outgoing: [], incoming: [] }));
    screen.frames.push(frame.id);
    if (frame.screen?.start) screen.start = true;
    const name = screenStateOf(frame);
    const state = screen.states.find((candidate) => candidate.name === name);
    if (state) state.frameIds.push(frame.id);
    else screen.states.push({ name, frameIds: [frame.id] });
  }
  return screens;
}

/** The links of every layer inside of a root frame, in the order of the layers. */
function readEdges(root: DesignNode, isModule: boolean): FlowEdge[] {
  const edges: FlowEdge[] = [];
  const from = screenIdOf(root);
  const fromState = screenStateOf(root);
  const visit = (node: DesignNode, around: string[]): void => {
    const path = [...around, node.name];
    for (const { screen, state, when } of linksOf(node))
      edges.push({
        from,
        to: screen,
        fromState,
        ...(state ? { toState: state } : {}),
        ...(when ? { when } : {}),
        nodeId: node.id,
        nodeName: node.name,
        path,
        ...(isModule && around[1] === NAVIGATION_LAYER ? { isMenu: true } : {}),
      });
    for (const child of node.children) visit(child, path);
  };
  visit(root, []);
  return edges;
}

/**
 * Reads the whole flow: groups root frames into screens by id, collects the
 * links of every layer as edges, and reports what is wrong with them.
 */
export function readFlow(doc: DesignDoc): FlowReport {
  const screens = readScreens(doc);
  const isModule = doc.jsonforms?.module !== undefined;
  const edges = doc.root.filter((root) => root.type === "frame").flatMap((root) => readEdges(root, isModule));
  const start = [...screens.values()].find((screen) => screen.start)?.id ?? null;
  const issues = flowIssues(doc, screens, edges, start);
  const shown = withoutMenuNoise(edges, start);
  for (const edge of shown) {
    screens.get(edge.from)!.outgoing.push(edge);
    screens.get(edge.to)?.incoming.push(edge);
  }
  return { screens: [...screens.values()], edges: shown, issues, start };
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
