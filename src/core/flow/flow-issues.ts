// What is wrong with the flow of a design: dangling links, unknown target states, a
// missing or doubled start and screens nobody can reach.

import type { DesignDoc, DesignNode } from "../design/model.ts";
import { walkNodes } from "../design/tree.ts";
import type { FlowEdge, FlowIssue, FlowScreen } from "./flow-report.ts";
import { linksOf } from "./links.ts";

type Screens = ReadonlyMap<string, FlowScreen>;

function startIssues(screens: Screens): FlowIssue[] {
  const starts = [...screens.values()].filter((screen) => screen.start);
  if (starts.length > 1) {
    const names = starts.map((screen) => screen.id).join(", ");
    return [{ severity: "warning", message: `${starts.length} screens are marked as the start (${names}) - the first one wins` }];
  }
  if (screens.size <= 1 || starts.length === 1) return [];
  return [{ severity: "warning", message: "No start screen - mark one with `start` so the flow has an entry point" }];
}

/** Links outside of any screen, and those that leave open where they lead. */
function linkIssues(doc: DesignDoc): FlowIssue[] {
  const loose: FlowIssue[] = [];
  const undecided: FlowIssue[] = [];
  for (const root of doc.root)
    walkNodes([root], (node: DesignNode) => {
      const links = linksOf(node);
      if (links.length === 0) return;
      const warn = (issues: FlowIssue[], says: string): void => void issues.push({ severity: "warning", message: `"${node.name}" ${says}`, nodeId: node.id });
      if (root.type !== "frame") warn(loose, `links to "${links[0].screen}" but sits outside any screen frame - the link is ignored`);
      else if (links.length > 1 && links.some((link) => !link.when)) warn(undecided, "leads to several screens, but does not say when it goes where");
    });
  return [...loose, ...undecided];
}

function edgeIssue({ from, to, toState, nodeId, nodeName, path }: FlowEdge, screens: Screens): FlowIssue[] {
  const target = screens.get(to);
  if (!target) return [{ severity: "error", message: `"${nodeName}" links to screen "${to}", which does not exist`, nodeId, screen: from }];
  if (!toState || target.states.some((state) => state.name === toState)) return [];
  const states = target.states.map((state) => state.name).join(", ");
  const message = `"${nodeName}" goes to ${to} state "${toState}", but ${to} only has ${states} (${path.join(" / ")})`;
  return [{ severity: "warning", message, nodeId, screen: from }];
}

function unreachable(screens: Screens, edges: readonly FlowEdge[], start: string | null): FlowIssue[] {
  if (!start) return [];
  const targets = new Map<string, string[]>();
  for (const { from, to } of edges) {
    const known = targets.get(from);
    if (known) known.push(to);
    else targets.set(from, [to]);
  }
  const reached = new Set([start]);
  // A set also visits what is added to it on the way.
  for (const id of reached) for (const to of targets.get(id) ?? []) reached.add(to);
  return [...screens.keys()]
    .filter((id) => !reached.has(id))
    .map((id) => ({ severity: "warning", message: `Screen "${id}" is unreachable from the start screen "${start}"`, screen: id }));
}

export function flowIssues(doc: DesignDoc, screens: Screens, edges: readonly FlowEdge[], start: string | null): FlowIssue[] {
  const issues = [...startIssues(screens), ...linkIssues(doc), ...edges.flatMap((edge) => edgeIssue(edge, screens)), ...unreachable(screens, edges, start)];
  const byText = new Map<string, FlowIssue>();
  for (const issue of issues) {
    const key = `${issue.severity}|${issue.message}|${issue.nodeId ?? ""}`;
    if (!byText.has(key)) byText.set(key, issue);
  }
  return [...byText.values()];
}
