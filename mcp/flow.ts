// Tools for screens, links and pictures.

import { DEFAULT_STATE, flowSummary, flowToJson, flowToMermaid, linksOf, readFlow, screenIdOf, screenStateOf, setLinks } from "../src/core/flow/flow.ts";
import { serializeDesign } from "../src/core/format/serialize.ts";
import { type DesignDoc, findNode } from "../src/core/design/model.ts";
import { bpmnXml } from "../src/exchange/diagrams/bpmn.ts";
import { mockFramesFor, renderMockImage } from "../src/exchange/image/export-image.ts";
import { screenMapOf } from "../src/exchange/diagrams/screen-map.ts";

// ---------------------------------------------------------------- flow

export function flowOverview(doc: DesignDoc): string {
  const report = readFlow(doc);
  const counts = flowSummary(report);
  const lines = [
    `${counts.screens} screen(s), ${counts.states} state(s), ${counts.edges} link(s), ${counts.issues} issue(s)`,
    `start ${report.start ?? "(none)"}`,
  ];
  for (const screen of report.screens) {
    const states = screen.states.map((state) => `${state.name}${state.frameIds.length > 1 ? ` x${state.frameIds.length}` : ""}`).join(", ");
    lines.push(`- ${screen.id}${screen.start ? " (start)" : ""}: states ${states}; ${screen.outgoing.length} out, ${screen.incoming.length} in`);
    for (const edge of screen.outgoing) {
      lines.push(
        `    -> ${edge.to}${edge.toState ? ` state ${edge.toState}` : ""}${edge.when ? ` when ${edge.when}` : ""}  from ${edge.path.slice(1).join(" / ")}`,
      );
    }
  }
  for (const issue of report.issues) lines.push(`${issue.severity.toUpperCase()} ${issue.message}`);
  return lines.join("\n");
}

export function linkLayer(doc: DesignDoc, args: { id: string; screen: string; state?: string; when?: string; add?: boolean }): string {
  const node = findNode(doc.root, args.id);
  if (!node) throw new Error(`no node with id ${args.id}`);
  const report = readFlow(doc);
  const target = report.screens.find((screen) => screen.id === args.screen);
  if (!target) {
    const known = report.screens.map((screen) => screen.id).join(", ") || "(none)";
    throw new Error(`no screen "${args.screen}" - screens: ${known}`);
  }
  if (args.state !== undefined && !target.states.some((state) => state.name === args.state)) {
    throw new Error(`screen ${args.screen} has no state "${args.state}" - states: ${target.states.map((state) => state.name).join(", ")}`);
  }
  const outcome = { screen: args.screen, ...(args.state ? { state: args.state } : {}), ...(args.when ? { when: args.when } : {}) };
  setLinks(node, [...(args.add ? linksOf(node) : []), outcome]);
  return [`${node.name} links to ${args.screen}${args.state ? ` · ${args.state}` : ""}${args.when ? ` when ${args.when}` : ""}`, "", serializeDesign(doc)].join(
    "\n",
  );
}

export function setScreen(doc: DesignDoc, args: { id: string; screen?: string; state?: string; start?: boolean }): string {
  const node = findNode(doc.root, args.id);
  if (!node) throw new Error(`no node with id ${args.id}`);
  if (!doc.root.includes(node)) throw new Error(`${node.name} is not a root frame - screens are root frames`);

  if (args.screen !== undefined) {
    const id = args.screen.trim();
    node.screen = { ...node.screen, id: id || undefined };
  }
  if (args.state !== undefined) {
    const state = args.state.trim();
    node.screen = { ...node.screen, state: state && state !== DEFAULT_STATE ? state : undefined };
  }
  if (args.start !== undefined) {
    if (args.start) {
      for (const frame of doc.root) if (frame.screen?.start) frame.screen.start = false;
    }
    node.screen = { ...node.screen, start: args.start };
  }
  if (node.screen && Object.values(node.screen).every((value) => value === undefined || value === false)) delete node.screen;

  const meta = `${screenIdOf(node)} · ${screenStateOf(node)}${node.screen?.start ? " (start)" : ""}`;
  return [`${node.name}: ${meta}`, "", serializeDesign(doc)].join("\n");
}

export function exportFlow(doc: DesignDoc, format: string): string {
  const report = readFlow(doc);
  if (format === "mermaid") return flowToMermaid(report);
  if (format === "json") return JSON.stringify(flowToJson(report), null, 2);
  if (format === "bpmn") return bpmnXml(screenMapOf(report, doc), doc.name);
  throw new Error("format must be mermaid, json or bpmn");
}

/**
 * SVG of the screens: all states side by side with their titles, or one state.
 */
export function exportMockImage(doc: DesignDoc, options: { screen?: string; state?: string; titles?: boolean } = {}): string {
  const frames = mockFramesFor(doc, options);
  return renderMockImage(doc, frames).svg;
}
