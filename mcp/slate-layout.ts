#!/usr/bin/env bun
/**
 * slate-layout MCP server: the design editor's layout engine as MCP tools,
 * so a coding LLM (Claude Code, OpenCode, ...) can make layout decisions on a
 * .slate design instead of guessing coordinates.
 *
 * Same minimal stdio protocol loop as the other local MCP servers
 * (newline-delimited JSON-RPC 2.0).
 *
 * Tools take the design inline (`design`) or from a file (`path`), and edits
 * return the updated design source.
 */
import { parseDesign, serializeDesign } from "../design-editor/src/format.ts";
import { computeLayout, boundsOf, fitView, type LayoutEntry } from "../design-editor/src/layout.ts";
import { exportJsonForms, importJsonForms, jsonformsIssues, parseDataSchema, parseUiSchema } from "../design-editor/src/jsonforms.ts";
import { DEFAULT_STATE, flowSummary, flowToJson, flowToMermaid, readFlow, screenIdOf, screenStateOf } from "../design-editor/src/flow.ts";
import { renderMockImage } from "../design-editor/src/export-image.ts";
import { findNode, walkNodes, type DesignDoc, type DesignNode, type JsonFormsElement } from "../design-editor/src/model.ts";
import { iconLabel } from "../design-editor/src/icons.ts";
import { expandHome } from "../src/util.ts";

const DESIGN_INPUT = {
  design: { type: "string", description: "The .slate design source to work on. Pass this or `path`. Node ids are index paths in the tree (0, 0.1, 0.1.2) and stay stable while the structure does." },
  path: { type: "string", description: "Path to a .slate file instead of inline `design`." },
};

const TOOLS = [
  {
    name: "layout_compute",
    description:
      "Compute the resolved layout of a .slate design: every node's world-space rectangle (x, y, width, height), in tree order. Use this before writing markup or CSS to get exact positions instead of guessing, and after edits to see where things ended up. Stack layouts (row/column) are resolved for you.",
    inputSchema: {
      type: "object",
      properties: {
        ...DESIGN_INPUT,
        node: { type: "string", description: "Only this node id and its subtree." },
      },
    },
  },
  {
    name: "layout_node",
    description:
      "Inspect one node by id: type, name, local position and size, resolved world rectangle, stack settings, text properties and its direct children. Use after layout_compute narrowed something down.",
    inputSchema: {
      type: "object",
      properties: {
        ...DESIGN_INPUT,
        id: { type: "string", description: "Node id (from layout_compute)." },
      },
      required: ["id"],
    },
  },
  {
    name: "layout_check",
    description:
      "Lint the layout: children that overflow their frame (frames clip, so they get cut off), unknown @token references, empty sizes, and sibling overlaps (reported as warnings - they are often intentional layering). Use after placing or stacking things.",
    inputSchema: { type: "object", properties: { ...DESIGN_INPUT } },
  },
  {
    name: "layout_place",
    description:
      "Move or resize one node and get the updated design back. Coordinates are in the parent's space (x/y) and go through the same clamping as the editor (width/height at least 1). Use it to fix what layout_check reported.",
    inputSchema: {
      type: "object",
      properties: {
        ...DESIGN_INPUT,
        id: { type: "string", description: "Node id to change." },
        x: { type: "number" },
        y: { type: "number" },
        width: { type: "number" },
        height: { type: "number" },
      },
      required: ["id"],
    },
  },
  {
    name: "layout_stack",
    description:
      "Turn a frame's children into a row or column stack (or back to free layout) and get the updated design back. Gap and padding default to the frame's current stack, else 12 and 16. Use it to make a frame lay out its content automatically.",
    inputSchema: {
      type: "object",
      properties: {
        ...DESIGN_INPUT,
        id: { type: "string", description: "Frame id." },
        direction: { type: "string", enum: ["row", "column", "none"], description: "Stack direction, or none to unstack." },
        gap: { type: "number", minimum: 0 },
        pad: { type: "number", minimum: 0 },
      },
      required: ["id", "direction"],
    },
  },
  {
    name: "layout_fit",
    description:
      "Fit the whole design into a viewport of a given size (like a phone or a browser window) and report the zoom and pan a viewer would get, plus the world rectangle shown. Use it to judge whether a design reads at a target screen size.",
    inputSchema: {
      type: "object",
      properties: {
        ...DESIGN_INPUT,
        width: { type: "number", description: "Viewport width in px." },
        height: { type: "number", description: "Viewport height in px." },
      },
      required: ["width", "height"],
    },
  },
  {
    name: "form_import",
    description:
      "Turn a JSONForms ui schema (plus an optional data schema) into a .slate design: layouts become stack frames, controls become MUI-flavoured previews. Returns the design source and any issues. Use it to start a JSONForms design or to convert an existing ui schema - especially for MUI search forms.",
    inputSchema: {
      type: "object",
      properties: {
        uiSchema: { type: "object", description: "The JSONForms ui schema (one element or an array), as JSON or a JSON string." },
        dataSchema: { type: "object", description: "Optional JSON schema of the form data - drives control inference and scope checks." },
        name: { type: "string", description: "Design name (default JSONForms)." },
      },
      required: ["uiSchema"],
    },
  },
  {
    name: "form_export",
    description:
      "Export the JSONForms ui schema from a .slate design and check it against the design's data schema. Bound layers become elements in tree order; unbound decoration is skipped. Use it to hand a design back to a React JSONForms app.",
    inputSchema: { type: "object", properties: { ...DESIGN_INPUT } },
  },
  {
    name: "form_check",
    description:
      "Check a JSONForms ui schema against an optional data schema: unknown scopes, controls without a scope, duplicate bindings, required properties without a control, empty layouts, bad Categorization children and rule conditions that do not resolve.",
    inputSchema: {
      type: "object",
      properties: {
        uiSchema: { type: "object", description: "The ui schema, as JSON or a JSON string." },
        dataSchema: { type: "object", description: "Optional data schema for scope checks." },
      },
      required: ["uiSchema"],
    },
  },
  {
    name: "flow_overview",
    description:
      "Read the app flow of a .slate design: every screen (a root frame) with its states, the links between screens, which screen is the start, and issues (dangling links, unknown target states, unreachable screens, missing start). Use it to understand an app's screens before changing navigation.",
    inputSchema: { type: "object", properties: { ...DESIGN_INPUT } },
  },
  {
    name: "flow_link",
    description:
      "Point a layer at a screen (and optionally one of its states) - the navigation a button triggers - and get the updated design back. The target must be an existing screen id from flow_overview.",
    inputSchema: {
      type: "object",
      properties: {
        ...DESIGN_INPUT,
        id: { type: "string", description: "Node id of the layer carrying the link." },
        screen: { type: "string", description: "Target screen id." },
        state: { type: "string", description: "Optional target state." },
      },
      required: ["id", "screen"],
    },
  },
  {
    name: "flow_screen",
    description:
      "Set the screen id, state or start flag of a root frame and get the updated design back. Frames sharing a screen id are states of the same screen; an empty screen or state resets to the frame name and \"default\". Setting start clears the flag on other screens.",
    inputSchema: {
      type: "object",
      properties: {
        ...DESIGN_INPUT,
        id: { type: "string", description: "Root frame node id." },
        screen: { type: "string", description: "Screen id (empty resets to the frame name)." },
        state: { type: "string", description: "State name (empty or \"default\" resets it)." },
        start: { type: "boolean", description: "Mark as the app's start screen (or unmark)." },
      },
      required: ["id"],
    },
  },
  {
    name: "flow_export",
    description:
      "Export the app flow as a Mermaid flowchart (screens, states and labelled links) or as JSON (screens, states, links with the layers that trigger them). Use it to drop the flow into docs, a PR description or a router skeleton.",
    inputSchema: {
      type: "object",
      properties: {
        ...DESIGN_INPUT,
        format: { type: "string", enum: ["mermaid", "json"], description: "Output format (default mermaid)." },
      },
    },
  },
  {
    name: "mock_export",
    description:
      "Export screens as an SVG image: every state of a screen is drawn next to each other with a title per state, or pass `state` for one. Returns SVG text you can save as .svg or rasterize to PNG. Use it to show a mock in docs or a PR, or to check how the states look side by side.",
    inputSchema: {
      type: "object",
      properties: {
        ...DESIGN_INPUT,
        screen: { type: "string", description: "Screen id (from flow_overview); every screen when omitted." },
        state: { type: "string", description: "Only this state of the screen." },
        titles: { type: "boolean", description: "Caption each frame (default true)." },
      },
    },
  },
];

/** MCP arguments may arrive as parsed JSON or as a JSON string. */
function jsonArg(value: unknown): unknown {
  if (value === undefined) return undefined;
  if (typeof value === "string") return JSON.parse(value);
  return value;
}

function uiSchemaArg(value: unknown): JsonFormsElement {
  const parsed = jsonArg(value);
  return parseUiSchema(typeof parsed === "string" ? parsed : JSON.stringify(parsed));
}

function dataSchemaArg(value: unknown): unknown {
  const parsed = jsonArg(value);
  if (parsed === undefined) return undefined;
  return parseDataSchema(typeof parsed === "string" ? parsed : JSON.stringify(parsed));
}

function countElements(element: JsonFormsElement): { elements: number; controls: number } {
  const children = Array.isArray(element.elements) ? (element.elements as JsonFormsElement[]) : [];
  let elements = 1;
  let controls = element.type === "Control" ? 1 : 0;
  for (const child of children) {
    const count = countElements(child);
    elements += count.elements;
    controls += count.controls;
  }
  return { elements, controls };
}

function issueLines(ui: JsonFormsElement, data: unknown): string[] {
  const issues = jsonformsIssues(ui, data);
  if (issues.length === 0) return ["no issues"];
  return issues.map((issue) => `${issue.severity.toUpperCase()} ${issue.message}${issue.path ? ` (${issue.path})` : ""}`);
}

export function importForm(uiSchema: unknown, dataSchema?: unknown, name?: string): string {
  const ui = uiSchemaArg(uiSchema);
  const data = dataSchemaArg(dataSchema);
  const doc = importJsonForms(ui, data, name || "JSONForms");
  const count = countElements(ui);
  return [
    `imported ${count.elements} element(s), ${count.controls} control(s)`,
    ...issueLines(ui, data),
    "",
    serializeDesign(doc),
  ].join("\n");
}

export function exportForm(doc: DesignDoc): string {
  const ui = exportJsonForms(doc);
  if (!ui) throw new Error("no layer in the design is bound to JSONForms - bind one in the editor or import a ui schema first");
  const count = countElements(ui);
  return [
    `exported ${count.elements} element(s), ${count.controls} control(s)`,
    ...issueLines(ui, doc.jsonforms?.dataSchema),
    "",
    JSON.stringify(ui, null, 2),
  ].join("\n");
}

export function checkForm(uiSchema: unknown, dataSchema?: unknown): string {
  const ui = uiSchemaArg(uiSchema);
  const data = dataSchemaArg(dataSchema);
  return issueLines(ui, data).join("\n");
}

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
    lines.push(
      `- ${screen.id}${screen.start ? " (start)" : ""}: states ${states}; ${screen.outgoing.length} out, ${screen.incoming.length} in`,
    );
    for (const edge of screen.outgoing) {
      lines.push(`    -> ${edge.to}${edge.toState ? ` state ${edge.toState}` : ""}  from ${edge.path.slice(1).join(" / ")}`);
    }
  }
  for (const issue of report.issues) lines.push(`${issue.severity.toUpperCase()} ${issue.message}`);
  return lines.join("\n");
}

export function linkLayer(doc: DesignDoc, args: { id: string; screen: string; state?: string }): string {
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
  node.link = args.state ? { screen: args.screen, state: args.state } : { screen: args.screen };
  return [`${node.name} links to ${args.screen}${args.state ? ` · ${args.state}` : ""}`, "", serializeDesign(doc)].join("\n");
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
  throw new Error("format must be mermaid or json");
}

/**
 * SVG of the screens: all states side by side with their titles, or one state.
 */
export function exportMockImage(doc: DesignDoc, options: { screen?: string; state?: string; titles?: boolean } = {}): string {
  const report = readFlow(doc);
  const screens = options.screen ? report.screens.filter((screen) => screen.id === options.screen) : report.screens;
  if (screens.length === 0) {
    throw new Error(`no screen "${options.screen}" (have: ${report.screens.map((screen) => screen.id).join(", ") || "none"})`);
  }
  const frames = screens.flatMap((screen) =>
    screen.states
      .filter((state) => !options.state || state.name === options.state)
      .flatMap((state) =>
        state.frameIds.map((frameId, index) => ({
          frameId,
          title:
            options.titles === false
              ? undefined
              : `${screens.length > 1 || screen.states.length > 1 ? `${screen.id} · ` : ""}${state.name}${state.frameIds.length > 1 ? ` ${index + 1}` : ""}`,
        })),
      ),
  );
  if (frames.length === 0) {
    throw new Error(`screen "${screens[0].id}" has no state "${options.state}" (have: ${screens[0].states.map((state) => state.name).join(", ")})`);
  }
  return renderMockImage(doc, frames).svg;
}

/** LLM-facing ids: the index path in the tree, stable across parses of the same design. */
export function assignPathIds(doc: DesignDoc): DesignDoc {
  const visit = (nodes: DesignNode[], prefix: string): void => {
    nodes.forEach((node, index) => {
      node.id = prefix ? `${prefix}.${index}` : String(index);
      visit(node.children, node.id);
    });
  };
  visit(doc.root, "");
  return doc;
}

export async function loadDesign(args: Record<string, unknown>): Promise<DesignDoc> {
  if (typeof args.design === "string" && args.design.trim()) return assignPathIds(parseDesign(args.design));
  if (typeof args.path === "string" && args.path.trim()) {
    const file = Bun.file(expandHome(args.path.trim()));
    if (!(await file.exists())) throw new Error(`no design file at ${args.path}`);
    return assignPathIds(parseDesign(await file.text()));
  }
  throw new Error("pass the design in `design` (.slate source) or in `path` (a .slate file)");
}

const round = (value: number): number => Math.round(value * 10) / 10;

function rectText(entry: LayoutEntry): string {
  return `${round(entry.w)}×${round(entry.h)} @ (${round(entry.x)}, ${round(entry.y)})`;
}

function nodeLine(entry: LayoutEntry, indent: number): string {
  const { node } = entry;
  const bits = [`${"  ".repeat(indent)}${node.name} [${node.type}] #${node.id} ${rectText(entry)}`];
  if (node.stack) bits.push(`stack ${node.stack.dir} gap=${node.stack.gap} pad=${node.stack.pad}`);
  if (!node.visible) bits.push("hidden");
  if (node.jsonforms) {
    const scope = typeof node.jsonforms.scope === "string" ? ` ${node.jsonforms.scope}` : "";
    bits.push(`jf ${node.jsonforms.type}${scope}`);
  }
  if (node.type === "text") bits.push(`"${node.text.split("\n")[0].slice(0, 40)}"`);
  if (node.icon) bits.push(`icon ${iconLabel(node.icon)}`);
  return bits.join("  ");
}

export function formatTree(doc: DesignDoc, only?: string): string {
  const layout = computeLayout(doc);
  const lines: string[] = [];
  const visit = (nodes: DesignNode[], depth: number): void => {
    for (const node of nodes) {
      const entry = layout.get(node.id);
      if (entry) lines.push(nodeLine(entry, depth));
      visit(node.children, depth + 1);
    }
  };
  if (only) {
    const node = findNode(doc.root, only);
    if (!node) throw new Error(`no node with id ${only}`);
    visit([node], 0);
  } else {
    visit(doc.root, 0);
  }
  const box = boundsOf([...layout.values()]);
  if (box) lines.push("", `Design "${doc.name}": ${layout.size} nodes, bounds ${round(box.w)}×${round(box.h)} at (${round(box.x)}, ${round(box.y)})`);
  return lines.join("\n");
}

export function describeNode(doc: DesignDoc, id: string): string {
  const node = findNode(doc.root, id);
  if (!node) throw new Error(`no node with id ${id}`);
  const layout = computeLayout(doc);
  const entry = layout.get(id)!;
  const lines = [
    `${node.name} [${node.type}] #${node.id}`,
    `local   ${round(node.x)}, ${round(node.y)}  ${round(node.w)}×${round(node.h)}`,
    `world   ${rectText(entry)}  (depth ${entry.depth})`,
    `style   fill=${node.fill} radius=${node.radius} opacity=${node.opacity}${node.border ? ` border=${node.border.width}px ${node.border.color}` : ""}`,
    `state   ${node.visible ? "visible" : "hidden"}${node.stack ? `  stack ${node.stack.dir} gap=${node.stack.gap} pad=${node.stack.pad}` : ""}`,
  ];
  if (node.type === "text") {
    lines.push(`text    "${node.text}"  ${node.fontSize}px / ${node.fontWeight}  ${node.textColor}  ${node.align}`);
  }
  if (node.icon) lines.push(`icon    ${iconLabel(node.icon)}  ${node.textColor}`);
  if (node.jsonforms) lines.push(`jf      ${JSON.stringify(node.jsonforms)}`);
  if (node.children.length > 0) {
    lines.push(`children (${node.children.length}):`);
    for (const child of node.children) {
      const childEntry = layout.get(child.id);
      if (childEntry) lines.push("  " + nodeLine(childEntry, 1));
    }
  }
  return lines.join("\n");
}

function pathOf(doc: DesignDoc, id: string): string {
  const parts: string[] = [];
  const visit = (nodes: DesignNode[], trail: string[]): boolean => {
    for (const node of nodes) {
      const next = [...trail, node.name];
      if (node.id === id) {
        parts.push(...next);
        return true;
      }
      if (visit(node.children, next)) return true;
    }
    return false;
  };
  visit(doc.root, []);
  return parts.join(" / ");
}

const intersects = (a: LayoutEntry, b: LayoutEntry): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

export function checkDesign(doc: DesignDoc): string {
  const layout = computeLayout(doc);
  const problems: string[] = [];
  const warnings: string[] = [];

  walkNodes(doc.root, (node, parent) => {
    const entry = layout.get(node.id);
    if (!entry) return;
    const where = pathOf(doc, node.id);

    if (entry.w <= 0 || entry.h <= 0) problems.push(`${where} (#${node.id}) has an empty size ${rectText(entry)}`);

    if (node.type === "icon" && !node.icon) {
      warnings.push(`${where} (#${node.id}) is an icon layer without an icon - it renders empty`);
    }

    if (parent && parent.type === "frame") {
      const parentEntry = layout.get(parent.id)!;
      const inside =
        entry.x >= parentEntry.x &&
        entry.y >= parentEntry.y &&
        entry.x + entry.w <= parentEntry.x + parentEntry.w &&
        entry.y + entry.h <= parentEntry.y + parentEntry.h;
      if (!inside) {
        problems.push(`${where} (#${node.id}) overflows its frame ${parent.name}: ${rectText(entry)} vs ${rectText(parentEntry)} - frames clip, so it gets cut off`);
      }
    }

    for (const [property, value] of [["fill", node.fill], ["textColor", node.textColor], ["border", node.border?.color ?? ""]] as const) {
      if (value.startsWith("@") && doc.tokens[value.slice(1)] === undefined) {
        problems.push(`${where} (#${node.id}) uses unknown token ${value} in ${property} - it renders magenta`);
      }
    }

    if (parent) {
      for (const sibling of parent.children) {
        if (sibling.id <= node.id) continue; // one warning per pair
        const other = layout.get(sibling.id);
        if (other && intersects(entry, other)) {
          warnings.push(`${where} overlaps ${sibling.name} (#${sibling.id}) - fine for badges and covers, suspicious otherwise`);
        }
      }
    }
  });

  const lines = [
    `checked ${layout.size} nodes: ${problems.length} problem(s), ${warnings.length} warning(s)`,
    ...problems.map((line) => `PROBLEM ${line}`),
    ...warnings.map((line) => `warning ${line}`),
  ];
  if (problems.length === 0 && warnings.length === 0) lines.push("the layout is clean");
  return lines.join("\n");
}

export function placeNode(doc: DesignDoc, args: { id: string; x?: number; y?: number; width?: number; height?: number }): string {
  const node = findNode(doc.root, args.id);
  if (!node) throw new Error(`no node with id ${args.id}`);
  if (args.x !== undefined) node.x = args.x;
  if (args.y !== undefined) node.y = args.y;
  if (args.width !== undefined) node.w = Math.max(1, args.width);
  if (args.height !== undefined) node.h = Math.max(1, args.height);
  const entry = computeLayout(doc).get(node.id)!;
  return [
    `${node.name} is now ${rectText(entry)} (local ${round(node.x)}, ${round(node.y)} ${round(node.w)}×${round(node.h)})`,
    "",
    serializeDesign(doc),
  ].join("\n");
}

export function stackFrame(doc: DesignDoc, args: { id: string; direction: string; gap?: number; pad?: number }): string {
  const node = findNode(doc.root, args.id);
  if (!node) throw new Error(`no node with id ${args.id}`);
  if (node.type !== "frame") throw new Error(`${node.name} is a ${node.type}, not a frame - only frames stack their children`);
  const direction = args.direction;
  if (!["row", "column", "none"].includes(direction)) throw new Error(`direction must be row, column or none`);
  if (direction === "none") {
    node.stack = null;
  } else {
    node.stack = {
      dir: direction as "row" | "column",
      gap: Math.max(0, args.gap ?? node.stack?.gap ?? 12),
      pad: Math.max(0, args.pad ?? node.stack?.pad ?? 16),
    };
  }
  const entry = computeLayout(doc).get(node.id)!;
  const first = node.children.map((child) => computeLayout(doc).get(child.id)).filter(Boolean)[0];
  return [
    direction === "none"
      ? `${node.name} is back to free layout`
      : `${node.name} stacks ${direction} (gap ${node.stack!.gap}, pad ${node.stack!.pad}) - ${rectText(entry)}`,
    first ? `first child ${first.node.name} at ${rectText(first)}` : "",
    "",
    serializeDesign(doc),
  ].join("\n");
}

export function fitDocument(doc: DesignDoc, width: number, height: number): string {
  if (!(width > 0) || !(height > 0)) throw new Error("width and height must be positive");
  const layout = computeLayout(doc);
  const view = fitView(doc, layout, width, height);
  const box = boundsOf([...layout.values()]);
  return [
    `viewport ${width}×${height}: zoom ${round(view.zoom)}, pan (${round(view.panX)}, ${round(view.panY)})`,
    box ? `design bounds ${round(box.w)}×${round(box.h)} - at zoom ${round(view.zoom)} that is ${round(box.w * view.zoom)}×${round(box.h * view.zoom)} on screen` : "empty design",
  ].join("\n");
}

export async function call(name: string, args: Record<string, unknown>): Promise<string> {
  switch (name) {
    case "layout_compute":
      return formatTree(await loadDesign(args), args.node ? String(args.node) : undefined);
    case "layout_node":
      return describeNode(await loadDesign(args), String(args.id ?? ""));
    case "layout_check":
      return checkDesign(await loadDesign(args));
    case "layout_place": {
      const doc = await loadDesign(args);
      return placeNode(doc, {
        id: String(args.id ?? ""),
        x: args.x === undefined ? undefined : Number(args.x),
        y: args.y === undefined ? undefined : Number(args.y),
        width: args.width === undefined ? undefined : Number(args.width),
        height: args.height === undefined ? undefined : Number(args.height),
      });
    }
    case "layout_stack":
      return stackFrame(await loadDesign(args), {
        id: String(args.id ?? ""),
        direction: String(args.direction ?? ""),
        gap: args.gap === undefined ? undefined : Number(args.gap),
        pad: args.pad === undefined ? undefined : Number(args.pad),
      });
    case "layout_fit":
      return fitDocument(await loadDesign(args), Number(args.width), Number(args.height));
    case "form_import":
      return importForm(args.uiSchema, args.dataSchema, args.name === undefined ? undefined : String(args.name));
    case "form_export":
      return exportForm(await loadDesign(args));
    case "form_check":
      return checkForm(args.uiSchema, args.dataSchema);
    case "flow_overview":
      return flowOverview(await loadDesign(args));
    case "flow_link":
      return linkLayer(await loadDesign(args), {
        id: String(args.id ?? ""),
        screen: String(args.screen ?? ""),
        state: args.state === undefined ? undefined : String(args.state),
      });
    case "flow_screen":
      return setScreen(await loadDesign(args), {
        id: String(args.id ?? ""),
        screen: args.screen === undefined ? undefined : String(args.screen),
        state: args.state === undefined ? undefined : String(args.state),
        start: args.start === undefined ? undefined : args.start === true || args.start === "true",
      });
    case "flow_export":
      return exportFlow(await loadDesign(args), String(args.format ?? "mermaid"));
    case "mock_export":
      return exportMockImage(await loadDesign(args), {
        screen: args.screen === undefined ? undefined : String(args.screen),
        state: args.state === undefined ? undefined : String(args.state),
        titles: args.titles === undefined ? undefined : args.titles === true || args.titles === "true",
      });
    default:
      throw new Error(`unknown tool ${name}`);
  }
}

function send(message: unknown): void {
  process.stdout.write(JSON.stringify(message) + "\n");
}

function result(id: unknown, value: unknown): void {
  send({ jsonrpc: "2.0", id, result: value });
}

function fail(id: unknown, code: number, message: string): void {
  send({ jsonrpc: "2.0", id, error: { code, message } });
}

if (import.meta.main) {
  let buffer = "";
  for await (const piece of Bun.stdin.stream()) {
    buffer += new TextDecoder().decode(piece);
    let newline: number;
    while ((newline = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (!line) continue;
      let message: { id?: unknown; method?: string; params?: Record<string, unknown> };
      try {
        message = JSON.parse(line);
      } catch {
        continue;
      }
      const { id, method, params } = message;
      try {
        if (method === "initialize") {
          result(id, {
            protocolVersion: String(params?.protocolVersion ?? "2025-06-18"),
            capabilities: { tools: {} },
            serverInfo: { name: "slate-layout", version: "1.0.0" },
          });
        } else if (method === "tools/list") {
          result(id, { tools: TOOLS });
        } else if (method === "tools/call") {
          const callParams = (params ?? {}) as { name?: string; arguments?: Record<string, unknown> };
          try {
            const text = await call(String(callParams.name ?? ""), callParams.arguments ?? {});
            result(id, { content: [{ type: "text", text }] });
          } catch (error) {
            result(id, { content: [{ type: "text", text: `Error: ${error instanceof Error ? error.message : String(error)}` }], isError: true });
          }
        } else if (method === "ping") {
          result(id, {});
        } else if (id != null && method && !method.startsWith("notifications/")) {
          fail(id, -32601, `Unknown method ${method}`);
        }
      } catch (error) {
        if (id != null) fail(id, -32603, error instanceof Error ? error.message : String(error));
      }
    }
  }
}
