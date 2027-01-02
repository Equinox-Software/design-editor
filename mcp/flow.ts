// Tools for screens and the links between them.

import { flowSummary, readFlow } from "../src/core/flow/flow.ts";
import type { DesignDoc } from "../src/core/design/model.ts";
import { bpmnXml } from "../src/exchange/diagrams/bpmn.ts";
import { screenMapOf } from "../src/exchange/diagrams/screen-map.ts";
import { boolArg, optionalText, requiredText } from "./args.ts";
import { change, loadDesign, nodeAt } from "./design-source.ts";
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
  return `${node.name} links to ${args.screen}${args.state ? ` · ${args.state}` : ""}${args.when ? ` when ${args.when}` : ""}`;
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
  return `${node.name}: ${meta}`;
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
    description: "The screens with their states, the links between them, the start screen, and what is wrong with the flow.",
    shorter: "Get the links of one screen with layout_compute and `screen`.",
    inputSchema: { type: "object", properties: { ...DESIGN_INPUT } },
    run: async (args) => flowOverview(await loadDesign(args)),
  },
  {
    name: "flow_link",
    description:
      "Let a layer lead to a screen, or to one of its states. When the result depends on something, call it once per outcome, each with `when` and all but the first with `add`.",
    inputSchema: {
      type: "object",
      properties: {
        ...EDIT_INPUT,
        id: { type: "string" },
        screen: { type: "string" },
        state: { type: "string" },
        when: { type: "string", description: 'Condition such as "the password is wrong".' },
        add: { type: "boolean", description: "Keep the outcomes it has." },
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
    description: "Set the screen id, the state or the start mark of a root frame. Frames with the same screen id are states of one screen.",
    inputSchema: {
      type: "object",
      properties: {
        ...EDIT_INPUT,
        id: { type: "string", description: "Root frame node id." },
        screen: { type: "string", description: "Empty for the name of the frame." },
        state: { type: "string", description: "Empty for the default state." },
        start: { type: "boolean" },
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
    description: "The flow as a Mermaid flowchart, as JSON or as a BPMN 2.0 process.",
    shorter: "Try the format mermaid, or write a file with `slate flow export <file> --out <file>`.",
    isWhole: true,
    inputSchema: {
      type: "object",
      properties: {
        ...DESIGN_INPUT,
        format: { type: "string", enum: ["mermaid", "json", "bpmn"] },
      },
    },
    run: async (args) => exportFlow(await loadDesign(args), String(args.format ?? "mermaid")),
  },
];
