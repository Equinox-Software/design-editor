// Tools for screens and the links between them.

import { flowSummary, readFlow } from "../src/core/flow/flow.ts";
import type { DesignDoc } from "../src/core/design/model.ts";
import { bpmnXml } from "../src/exchange/diagrams/bpmn.ts";
import { screenMapOf } from "../src/exchange/diagrams/screen-map.ts";
import { boolArg, optionalText, requiredText } from "./args.ts";
import { change, loadDesign, nodeAt, withDesign } from "./design-source.ts";
import { DESIGN_INPUT, EDIT_INPUT, type Tool } from "./tool.ts";
import { DEFAULT_STATE, screenIdOf, screenStateOf } from "../src/core/flow/screens.ts";
import { flowToJson, flowToMermaid } from "../src/core/flow/flow-export.ts";
import { linksOf, setLinks } from "../src/core/flow/links.ts";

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
  const node = nodeAt(doc, args.id);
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
  return withDesign(`${node.name} links to ${args.screen}${args.state ? ` · ${args.state}` : ""}${args.when ? ` when ${args.when}` : ""}`, doc);
}

export function setScreen(doc: DesignDoc, args: { id: string; screen?: string; state?: string; start?: boolean }): string {
  const node = nodeAt(doc, args.id);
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
  return withDesign(`${node.name}: ${meta}`, doc);
}

export function exportFlow(doc: DesignDoc, format: string): string {
  const report = readFlow(doc);
  if (format === "mermaid") return flowToMermaid(report);
  if (format === "json") return JSON.stringify(flowToJson(report), null, 2);
  if (format === "bpmn") return bpmnXml(screenMapOf(report, doc), doc.name);
  throw new Error("format must be mermaid, json or bpmn");
}

export const flowTools: Tool[] = [
  {
    name: "flow_overview",
    description:
      "Read the app flow of a .slate design: every screen (a root frame) with its states, the links between screens, which screen is the start, and issues (dangling links, unknown target states, unreachable screens, missing start). Use it to understand an app's screens before changing navigation.",
    inputSchema: { type: "object", properties: { ...DESIGN_INPUT } },
    run: async (args) => flowOverview(await loadDesign(args)),
  },
  {
    name: "flow_link",
    description:
      "Point a layer at a screen (and optionally one of its states) - the navigation a button triggers - and get the updated design back. The target must be an existing screen id from flow_overview. When the result depends on something, give every outcome its condition: the first call with `when`, the others with `when` and `add`.",
    inputSchema: {
      type: "object",
      properties: {
        ...EDIT_INPUT,
        id: { type: "string", description: "Node id of the layer carrying the link." },
        screen: { type: "string", description: "Target screen id." },
        state: { type: "string", description: "Optional target state." },
        when: { type: "string", description: 'Condition it leads there under, e.g. "the password is wrong".' },
        add: { type: "boolean", description: "Keep the outcomes the layer has and add this one." },
      },
      required: ["id", "screen"],
    },
    run: (args) =>
      change(args, (doc) =>
        linkLayer(doc, {
          id: requiredText(args.id),
          screen: requiredText(args.screen),
          state: optionalText(args.state),
          when: optionalText(args.when),
          add: boolArg(args.add),
        }),
      ),
  },
  {
    name: "flow_screen",
    description:
      'Set the screen id, state or start flag of a root frame and get the updated design back. Frames sharing a screen id are states of the same screen; an empty screen or state resets to the frame name and "default". Setting start clears the flag on other screens.',
    inputSchema: {
      type: "object",
      properties: {
        ...EDIT_INPUT,
        id: { type: "string", description: "Root frame node id." },
        screen: { type: "string", description: "Screen id (empty resets to the frame name)." },
        state: { type: "string", description: 'State name (empty or "default" resets it).' },
        start: { type: "boolean", description: "Mark as the app's start screen (or unmark)." },
      },
      required: ["id"],
    },
    run: (args) =>
      change(args, (doc) =>
        setScreen(doc, {
          id: requiredText(args.id),
          screen: optionalText(args.screen),
          state: optionalText(args.state),
          start: args.start === undefined ? undefined : boolArg(args.start),
        }),
      ),
  },
  {
    name: "flow_export",
    description:
      "Export the app flow as a Mermaid flowchart (screens, states and labelled links), as JSON (screens, states, links with the layers that trigger them) or as a BPMN 2.0 process. Use it to drop the flow into docs, a PR description or a router skeleton.",
    inputSchema: {
      type: "object",
      properties: {
        ...DESIGN_INPUT,
        format: { type: "string", enum: ["mermaid", "json", "bpmn"], description: "Output format (default mermaid)." },
      },
    },
    run: async (args) => exportFlow(await loadDesign(args), String(args.format ?? "mermaid")),
  },
];
