#!/usr/bin/env bun
/**
 * slate-layout MCP server: the design editor's layout engine and editing tools
 * (layout, flow, JSONForms, layers, tokens, components, checks, PNG and i18n),
 * so a coding LLM (Claude Code, OpenCode, ...) can inspect, change, check and
 * render a .slate design without brittle text editing.
 *
 * Same minimal stdio protocol loop as the other local MCP servers
 * (newline-delimited JSON-RPC 2.0).
 *
 * Tools take the design inline (`design`) or from a file (`path`). Edits
 * return the updated design source, or write it back to the file with `save`.
 * `editor_context` tells what is open and selected in the running editor.
 *
 * The editor's server answers the same messages over HTTP at /mcp.
 */
import { parseDesign } from "../src/core/format/parse.ts";
import { serializeDesign } from "../src/core/format/serialize.ts";
import { computeLayout, boundsOf, fitView, type LayoutEntry } from "../src/core/layout.ts";
import { exportJsonForms, jsonformsIssues, parseDataSchema, parseUiSchema } from "../src/exchange/jsonforms/bundle.ts";
import { importJsonForms } from "../src/exchange/jsonforms/nodes.ts";
import { DEFAULT_STATE, flowSummary, flowToJson, flowToMermaid, linksOf, readFlow, screenIdOf, screenStateOf, setLinks } from "../src/core/flow.ts";
import { bpmnXml } from "../src/exchange/bpmn.ts";
import { screenMapOf } from "../src/exchange/screen-map.ts";
import { mockFramesFor, renderMockImage } from "../src/exchange/export-image.ts";
import { findNode, walkNodes, type DesignDoc, type DesignNode, type JsonFormsElement } from "../src/core/model.ts";
import { iconLabel } from "../src/core/icons.ts";
import { describeLayers, tasksOf } from "../src/core/agent-tags.ts";
import { parseWithLibraries } from "../src/core/library.ts";
import { addNode, createComponent, deleteNode, exportI18n, setToken, updateNode } from "../src/core/edit.ts";
import { designChecks, formatChecks } from "../src/core/checks.ts";
import { base64Png, renderScreenPng } from "../src/exchange/raster.ts";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { readEditorContext } from "../server/editor-context.ts";
import { contentVersion, expandHome, listProjects, projectsRoot, writeProjectFile } from "../server/project-server.ts";

const DESIGN_INPUT = {
  design: { type: "string", description: "The .slate design source to work on. Pass this or `path`. Node ids are index paths in the tree (0, 0.1, 0.1.2) and stay stable while the structure does." },
  path: { type: "string", description: "Path to a .slate file instead of inline `design`." },
};

const EDIT_INPUT = {
  ...DESIGN_INPUT,
  save: { type: "boolean", description: "With `path`: write the change to the file and only get a short confirmation back. An open editor shows it at once." },
};

const TOOLS = [
  {
    name: "editor_context",
    description:
      "What the person has open in the Slate editor right now: the design file, the layers they selected and the ones they tagged as @1, @2, … Start here when they say \"this screen\", \"the selected button\" or \"@2\".",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "design_list",
    description: "Every design project on this machine with the paths of its .slate files, the codebase it belongs to and how many tasks are open.",
    inputSchema: { type: "object", properties: {} },
  },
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
        ...EDIT_INPUT,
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
        ...EDIT_INPUT,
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
  },
  {
    name: "flow_screen",
    description:
      "Set the screen id, state or start flag of a root frame and get the updated design back. Frames sharing a screen id are states of the same screen; an empty screen or state resets to the frame name and \"default\". Setting start clears the flag on other screens.",
    inputSchema: {
      type: "object",
      properties: {
        ...EDIT_INPUT,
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
      "Export the app flow as a Mermaid flowchart (screens, states and labelled links) as JSON (screens, states, links with the layers that trigger them) or as a BPMN 2.0 process. Use it to drop the flow into docs, a PR description or a router skeleton.",
    inputSchema: {
      type: "object",
      properties: {
        ...DESIGN_INPUT,
        format: { type: "string", enum: ["mermaid", "json", "bpmn"], description: "Output format (default mermaid)." },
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
  {
    name: "node_add",
    description:
      "Add a layer to the design and return the updated design: frame, rect, ellipse, text, icon or image, or a ready-made component id (button, input, card, dialog, ...). Put it inside a frame with `parent` or on the root canvas; x/y are in the parent space and default to 0, 0. Use layout_compute afterwards to see the resolved rectangles.",
    inputSchema: {
      type: "object",
      properties: {
        ...EDIT_INPUT,
        type: { type: "string", description: "frame, rect, ellipse, text, icon, image, or a component id such as button, input, card or dialog." },
        parent: { type: "string", description: "Parent node id; omit to add on the root canvas." },
        index: { type: "integer", description: "Position among the parent's children (default append)." },
        name: { type: "string" },
        x: { type: "number" },
        y: { type: "number" },
        width: { type: "number" },
        height: { type: "number" },
        fill: { type: "string", description: "Hex color, @token or none." },
        radius: { type: "number" },
        opacity: { type: "number", minimum: 0, maximum: 1 },
        visible: { type: "boolean" },
        text: { type: "string" },
        textColor: { type: "string" },
        fontSize: { type: "number" },
        fontWeight: { type: "number" },
        align: { type: "string", enum: ["left", "center", "right"] },
        border: { type: "object", description: "{ color, width } or null.", properties: { color: { type: "string" }, width: { type: "number" } } },
        shadow: { type: "object", description: "{ x, y, blur, spread, color }." },
        icon: { type: "string", description: 'Icon name or reference, e.g. "mui Home filled" or "mdi:home".' },
        component: { type: "string", description: "Component type override for this layer." },
        stack: { type: "object", description: "{ dir: row|column, gap, pad, wrap? }." },
        link: { type: "object", description: "{ screen, state?, when?, or?: [{ screen, state?, when? }] } navigation target; `when` is the condition, `or` the other outcomes." },
        image: { type: "string", description: "Name of an embedded picture (image-data) to show." },
      },
      required: ["type"],
    },
  },
  {
    name: "node_update",
    description:
      "Change properties of one layer by id (name, position, size, fill, text, opacity, visibility, border, shadow, stack, link, icon, component or parent/index) and return the updated design. Pass fields at the top level or inside `patch`.",
    inputSchema: {
      type: "object",
      properties: {
        ...EDIT_INPUT,
        id: { type: "string", description: "Node id to update." },
        patch: { type: "object", description: "Fields to change; same keys as the top-level properties." },
        name: { type: "string" },
        x: { type: "number" },
        y: { type: "number" },
        width: { type: "number" },
        height: { type: "number" },
        fill: { type: "string" },
        background: { type: "string" },
        color: { type: "string" },
        radius: { type: "number" },
        opacity: { type: "number", minimum: 0, maximum: 1 },
        visible: { type: "boolean" },
        text: { type: "string" },
        textColor: { type: "string" },
        fontSize: { type: "number" },
        fontWeight: { type: "number" },
        align: { type: "string", enum: ["left", "center", "right"] },
        border: { type: "object", description: "{ color, width } or null." },
        shadow: { type: "object", description: "{ x, y, blur, spread, color } or null." },
        stack: { type: "object", description: "{ dir: row|column, gap, pad, wrap? } or null." },
        link: { type: "object", description: "{ screen, state?, when?, or?: [{ screen, state?, when? }] } or null. Replaces all outcomes." },
        icon: { type: "string", description: 'Icon reference, e.g. "mui Home filled" or "mdi:home".' },
        component: { type: "string" },
        parent: { type: "string", description: "Move into this parent node id (empty moves to the canvas root)." },
        index: { type: "integer", description: "Move to this child index." },
      },
      required: ["id"],
    },
  },
  {
    name: "node_delete",
    description: "Delete a layer by id, including its whole subtree, and return the updated design.",
    inputSchema: {
      type: "object",
      properties: {
        ...EDIT_INPUT,
        id: { type: "string", description: "Node id to delete." },
      },
      required: ["id"],
    },
  },
  {
    name: "token_set",
    description: "Set, change or remove (value null or remove true) a color token on the document and return the updated design. Layers can reference it as @name.",
    inputSchema: {
      type: "object",
      properties: {
        ...EDIT_INPUT,
        name: { type: "string", description: "Token name without the @ prefix." },
        value: { type: "string", description: "Color value such as #1976d2, or null to remove the token." },
        remove: { type: "boolean", description: "Remove the token instead of setting it." },
      },
      required: ["name"],
    },
  },
  {
    name: "component_create",
    description:
      "Make a layer a reusable component master and return the updated design. Pass the layer `id` (and optional `name`), or a layer spec with `type`/`parent` to create and mark it in one step. Copies can then reference the component by name.",
    inputSchema: {
      type: "object",
      properties: {
        ...EDIT_INPUT,
        id: { type: "string", description: "Existing layer to turn into a component." },
        name: { type: "string", description: "Component name (defaults to the layer name, made unique)." },
        parent: { type: "string", description: "For a new spec: parent frame id." },
        type: { type: "string", description: "For a new spec: layer type or component id." },
        width: { type: "number" },
        height: { type: "number" },
        x: { type: "number" },
        y: { type: "number" },
        fill: { type: "string" },
        text: { type: "string" },
        spec: { type: "object", description: "Optional node_add spec for creating the layer first." },
      },
    },
  },
  {
    name: "checks_run",
    description:
      "Run the editor's design checks on the design (contrast, cut-off text, small targets, viewport layouts, missing tokens, flow and library issues) and report errors and warnings. Return text or a JSON array.",
    inputSchema: {
      type: "object",
      properties: {
        ...DESIGN_INPUT,
        format: { type: "string", enum: ["text", "json"], description: "Report format (default text)." },
      },
    },
  },
  {
    name: "render_png",
    description:
      "Render a screen, a state or the whole design to a PNG image (returned as MCP image content and optionally saved with `out`). Uses the same mock sheet layout as mock_export; defaults to no title and no padding.",
    inputSchema: {
      type: "object",
      properties: {
        ...DESIGN_INPUT,
        screen: { type: "string", description: "Screen id; every screen when omitted." },
        state: { type: "string", description: "Only this state of the screen." },
        scale: { type: "number", description: "Integer scale 1-4 (default 1)." },
        titles: { type: "boolean", description: "Caption each frame (default false)." },
        padding: { type: "number", description: "Outer padding in px (default 0)." },
        gap: { type: "number", description: "Gap between frames in px." },
        background: { type: "string", description: "Canvas background color." },
        out: { type: "string", description: "Optional file path to write the PNG to as well." },
      },
    },
  },
  {
    name: "i18n_export",
    description:
      "Export the texts of the design in one language, by message key, as messages.json for React or messages.properties for Java/Tabris. Returns the file content.",
    inputSchema: {
      type: "object",
      properties: {
        ...DESIGN_INPUT,
        format: { type: "string", enum: ["json", "properties"], description: "Output format (default json)." },
        language: { type: "string", description: "Language such as de; the one the design is written in when left out." },
      },
    },
  },
  {
    name: "agent_tasks",
    description:
      "List the tasks a person left on layers in the design editor: what to do, and for each layer its node id, path, screen, size, the code it was drawn from and its .slate source. Start here when asked to work on the tasks of a design.",
    inputSchema: { type: "object", properties: { ...DESIGN_INPUT } },
  },
  {
    name: "agent_task_done",
    description: "Remove the task from a layer once it is done and get the updated design back.",
    inputSchema: {
      type: "object",
      properties: { ...EDIT_INPUT, id: { type: "string", description: "Node id from agent_tasks." } },
      required: ["id"],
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
      lines.push(`    -> ${edge.to}${edge.toState ? ` state ${edge.toState}` : ""}${edge.when ? ` when ${edge.when}` : ""}  from ${edge.path.slice(1).join(" / ")}`);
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
  return [`${node.name} links to ${args.screen}${args.state ? ` · ${args.state}` : ""}${args.when ? ` when ${args.when}` : ""}`, "", serializeDesign(doc)].join("\n");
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

interface DesignSource {
  text: string;
  path: string | null;
}

/** Reads the design an edit is made to. */
async function readSource(args: Record<string, unknown>): Promise<DesignSource> {
  if (typeof args.design === "string" && args.design.trim()) return { text: args.design, path: null };
  if (typeof args.path === "string" && args.path.trim()) {
    const path = resolve(expandHome(args.path.trim()));
    const file = Bun.file(path);
    if (!(await file.exists())) throw new Error(`no design file at ${args.path}`);
    return { text: await file.text(), path };
  }
  throw new Error("pass the design in `design` (.slate source) or in `path` (a .slate file)");
}

export async function loadDesign(args: Record<string, unknown>): Promise<DesignDoc> {
  return parseSource(await readSource(args));
}

/** Parses a design; the libraries of one in a file are read from beside it. */
async function parseSource({ text, path }: DesignSource): Promise<DesignDoc> {
  if (path === null) return assignPathIds(parseDesign(text));
  const doc = await parseWithLibraries(text, basename(path), async (library) => {
    try {
      const file = Bun.file(resolve(dirname(path), library));
      return (await file.exists()) ? await file.text() : null;
    } catch {
      return null;
    }
  });
  return assignPathIds(doc);
}

/** Writes a file; one of a project gets a version in its history, like a save in the editor. */
async function saveDesign(path: string, before: string, after: string): Promise<void> {
  const root = projectsRoot();
  const [project, ...rest] = relative(root, path).split(sep);
  if (isAbsolute(project) || project === ".." || rest.length === 0) await Bun.write(path, after);
  else await writeProjectFile(root, project, rest.join("/"), after, contentVersion(before));
}

/** Makes a change and returns what `edit` says about it, or saves it when asked to. */
async function change(args: Record<string, unknown>, edit: (doc: DesignDoc) => string): Promise<string> {
  const source = await readSource(args);
  const doc = await parseSource(source);
  const answer = edit(doc);
  if (args.save !== true && args.save !== "true") return answer;
  if (source.path === null) throw new Error("`save` needs the design as `path`");
  const after = serializeDesign(doc);
  await saveDesign(source.path, source.text, after);
  const note = answer.endsWith(after) ? answer.slice(0, -after.length).trim() : answer;
  return `${note ? `${note}\n` : ""}saved ${source.path}`;
}

function age(date: string, now = Date.now()): string {
  const minutes = Math.round((now - Date.parse(date)) / 60_000);
  return minutes < 1 ? "just now" : minutes < 60 ? `${minutes} min ago` : minutes < 48 * 60 ? `${Math.round(minutes / 60)} h ago` : `${Math.round(minutes / 1440)} days ago`;
}

export async function describeEditor(root: string = projectsRoot()): Promise<string> {
  const context = await readEditorContext(root);
  if (!context) return "The Slate editor has not been opened on this machine yet.";
  if (!context.file) return `The design in the editor belongs to no project file (${age(context.updatedAt)}). Ask the person to save it into a project, or use design_list.`;
  const path = join(root, context.file.project, context.file.path);
  const doc = await loadDesign({ path });
  const existing = (ids: string[]): string[] => ids.filter((id) => findNode(doc.root, id));
  const tags = existing(context.tags);
  const selection = existing(context.selection);
  const tasks = tasksOf(doc).length;
  const shown = tags.length > 0 ? tags : selection;
  const ids = shown.map((id, index) => `@${index + 1} is #${id}`).join(", ");
  const facts = [
    `Open in the editor (${age(context.updatedAt)}): ${path}`,
    ...(context.isDirty ? ["The editor has changes that are not saved in this file yet, so layers may be off. Ask the person to save before you edit it."] : []),
    ...(tasks > 0 ? [`${tasks} open task(s): see agent_tasks.`] : []),
    shown.length === 0 ? "Nothing is tagged or selected." : `${tags.length > 0 ? "Tagged" : "Selected"} layers: ${ids}`,
  ];
  return shown.length === 0 ? facts.join("\n") : describeLayers(doc, computeLayout(doc), shown.map((id) => ({ id })), { file: path, prompt: facts.join("\n") });
}

export async function describeProjects(root: string = projectsRoot()): Promise<string> {
  const projects = await listProjects(root);
  if (projects.length === 0) return `No design projects in ${root}.`;
  const parts = await Promise.all(
    projects.map(async (project) => {
      const files = await Promise.all(
        project.files.map(async (file) => {
          const path = join(project.path, file.path);
          const tasks = await loadDesign({ path }).then((doc) => tasksOf(doc).length, () => null);
          return `- ${path}${tasks === null ? "  (not readable)" : tasks > 0 ? `  (${tasks} open task(s))` : ""}`;
        }),
      );
      return [`${project.name}${project.codebase ? `  - codebase ${project.codebase.path}` : ""}`, ...files].join("\n");
    }),
  );
  return parts.join("\n\n");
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

export function listTasks(doc: DesignDoc, file?: string): string {
  const tasks = tasksOf(doc);
  if (tasks.length === 0) return `No tasks in "${doc.name}".`;
  const ids = tasks.map(({ node }, index) => `@${index + 1} is #${node.id}`).join(", ");
  return describeLayers(doc, computeLayout(doc), tasks.map(({ node, text }) => ({ id: node.id, task: text })), { file, prompt: `${tasks.length} open: ${ids}` });
}

export function finishTask(doc: DesignDoc, id: string): string {
  const node = findNode(doc.root, id);
  if (!node) throw new Error(`no node with id ${id}`);
  if (!node.task) throw new Error(`"${node.name}" (#${id}) has no task`);
  delete node.task;
  return serializeDesign(doc);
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
    const previous = node.stack;
    const stack = {
      ...(previous ?? {}),
      dir: direction as "row" | "column",
      gap: Math.max(0, args.gap ?? previous?.gap ?? 12),
      pad: Math.max(0, args.pad ?? previous?.pad ?? 16),
    };
    if (direction === "column") delete stack.wrap;
    else if (previous?.wrap) stack.wrap = true;
    node.stack = stack;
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

export interface ToolOutput {
  text: string;
  image?: { data: string; mimeType: string };
}

function boolArg(value: unknown, fallback = false): boolean {
  if (value === undefined) return fallback;
  return value === true || value === "true" || value === 1 || value === "1";
}

function numberArg(value: unknown, fallback: number | undefined): number | undefined {
  if (value === undefined || value === null || value === "") return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

export async function callWithContent(name: string, args: Record<string, unknown>): Promise<ToolOutput> {
  if (name === "render_png") {
    const doc = await loadDesign(args);
    const result = renderScreenPng(doc, {
      screen: args.screen === undefined || args.screen === "" ? undefined : String(args.screen),
      state: args.state === undefined || args.state === "" ? undefined : String(args.state),
      scale: numberArg(args.scale, 1),
      titles: boolArg(args.titles, false),
      padding: numberArg(args.padding, 0),
      gap: numberArg(args.gap, undefined),
      background: args.background === undefined ? undefined : String(args.background),
    });
    const out = typeof args.out === "string" && args.out.trim() ? expandHome(args.out.trim()) : null;
    if (out) await Bun.write(out, result.png);
    const target = [args.screen ? `screen "${String(args.screen)}"` : "all screens", args.state ? `state "${String(args.state)}"` : ""].filter(Boolean).join(" · ");
    const text = `rendered ${target} · ${result.width}×${result.height} px · ${result.frameCount} frame(s)${out ? ` · ${out}` : ""}`;
    return { text, image: { data: base64Png(result.png), mimeType: "image/png" } };
  }
  return { text: await call(name, args) };
}

export async function call(name: string, args: Record<string, unknown>): Promise<string> {
  switch (name) {
    case "editor_context":
      return describeEditor();
    case "design_list":
      return describeProjects();
    case "layout_compute":
      return formatTree(await loadDesign(args), args.node ? String(args.node) : undefined);
    case "layout_node":
      return describeNode(await loadDesign(args), String(args.id ?? ""));
    case "layout_check":
      return checkDesign(await loadDesign(args));
    case "layout_place":
      return change(args, (doc) =>
        placeNode(doc, {
          id: String(args.id ?? ""),
          x: args.x === undefined ? undefined : Number(args.x),
          y: args.y === undefined ? undefined : Number(args.y),
          width: args.width === undefined ? undefined : Number(args.width),
          height: args.height === undefined ? undefined : Number(args.height),
        }),
      );
    case "layout_stack":
      return change(args, (doc) =>
        stackFrame(doc, {
          id: String(args.id ?? ""),
          direction: String(args.direction ?? ""),
          gap: args.gap === undefined ? undefined : Number(args.gap),
          pad: args.pad === undefined ? undefined : Number(args.pad),
        }),
      );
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
      return change(args, (doc) =>
        linkLayer(doc, {
          id: String(args.id ?? ""),
          screen: String(args.screen ?? ""),
          state: args.state === undefined ? undefined : String(args.state),
          when: args.when === undefined ? undefined : String(args.when),
          add: args.add === true || args.add === "true",
        }),
      );
    case "flow_screen":
      return change(args, (doc) =>
        setScreen(doc, {
          id: String(args.id ?? ""),
          screen: args.screen === undefined ? undefined : String(args.screen),
          state: args.state === undefined ? undefined : String(args.state),
          start: args.start === undefined ? undefined : args.start === true || args.start === "true",
        }),
      );
    case "flow_export":
      return exportFlow(await loadDesign(args), String(args.format ?? "mermaid"));
    case "mock_export":
      return exportMockImage(await loadDesign(args), {
        screen: args.screen === undefined ? undefined : String(args.screen),
        state: args.state === undefined ? undefined : String(args.state),
        titles: args.titles === undefined ? undefined : args.titles === true || args.titles === "true",
      });
    case "node_add":
      return change(args, (doc) => {
        const { node, parentId } = addNode(doc, args);
        const parentName = parentId ? findNode(doc.root, parentId)?.name ?? parentId : null;
        assignPathIds(doc);
        const where = parentName ? `inside ${parentName}` : "on the canvas";
        return [`Added ${node.type} "${node.name}" #${node.id} ${where} at ${round(node.x)}, ${round(node.y)} ${round(node.w)}×${round(node.h)}`, "", serializeDesign(doc)].join("\n");
      });
    case "node_update":
      return change(args, (doc) => {
        const id = String(args.id ?? "");
        if (!id) throw new Error("id is required");
        const { node, changed } = updateNode(doc, id, args);
        return [
          changed.length > 0 ? `Updated "${node.name}" #${node.id}: ${changed.join(", ")}` : `"${node.name}" #${node.id} is unchanged`,
          "",
          serializeDesign(doc),
        ].join("\n");
      });
    case "node_delete":
      return change(args, (doc) => {
        const id = String(args.id ?? "");
        if (!id) throw new Error("id is required");
        const { node, layers } = deleteNode(doc, id);
        return [`Deleted ${node.type} "${node.name}" #${id}${layers > 1 ? ` (${layers} layers)` : ""}`, "", serializeDesign(doc)].join("\n");
      });
    case "token_set":
      return change(args, (doc) => {
        const result = setToken(doc, args.name, args.value, boolArg(args.remove, false));
        const message = result.value === null
          ? result.removed
            ? `Removed token ${result.name}`
            : `Token ${result.name} was not set`
          : `Token ${result.name} = ${result.value}`;
        return [message, "", serializeDesign(doc)].join("\n");
      });
    case "component_create":
      return change(args, (doc) => {
        const { node, name } = createComponent(doc, args);
        assignPathIds(doc);
        return [`Made "${node.name}" #${node.id} the component "${name}"`, "", serializeDesign(doc)].join("\n");
      });
    case "checks_run": {
      const doc = await loadDesign(args);
      const findings = designChecks(doc);
      return formatChecks(findings, { json: String(args.format ?? "text") === "json", ids: true });
    }
    case "i18n_export":
      return exportI18n(await loadDesign(args), String(args.format ?? "json"), args.language === undefined ? undefined : String(args.language));
    case "agent_tasks":
      return listTasks(await loadDesign(args), args.path === undefined ? undefined : String(args.path));
    case "agent_task_done":
      return change(args, (doc) => finishTask(doc, String(args.id ?? "")));
    default:
      throw new Error(`unknown tool ${name}`);
  }
}

const INSTRUCTIONS = `Slate designs are text files (.slate) that hold screens of an app. Use editor_context to see what the person is looking at and agent_tasks for the work they left on layers. Change designs with \`path\` and \`save: true\`, check them with layout_check, and call agent_task_done for every finished task.`;

export interface RpcMessage {
  id?: unknown;
  method?: string;
  params?: Record<string, unknown>;
}

/** Answers one JSON-RPC message; null when it wants no answer. */
export async function handleMessage({ id, method, params }: RpcMessage): Promise<object | null> {
  if (id === undefined || id === null || !method) return null;
  const result = (value: unknown): object => ({ jsonrpc: "2.0", id, result: value });
  switch (method) {
    case "initialize":
      return result({
        protocolVersion: String(params?.protocolVersion ?? "2025-06-18"),
        capabilities: { tools: {} },
        serverInfo: { name: "slate-layout", version: "1.1.0" },
        instructions: INSTRUCTIONS,
      });
    case "tools/list":
      return result({ tools: TOOLS });
    case "tools/call":
      try {
        const { text, image } = await callWithContent(String(params?.name ?? ""), (params?.arguments ?? {}) as Record<string, unknown>);
        return result({ content: [{ type: "text", text }, ...(image ? [{ type: "image", ...image }] : [])] });
      } catch (error) {
        return result({ content: [{ type: "text", text: `Error: ${error instanceof Error ? error.message : String(error)}` }], isError: true });
      }
    case "ping":
      return result({});
    default:
      return { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown method ${method}` } };
  }
}

if (import.meta.main) {
  const decoder = new TextDecoder();
  let buffer = "";
  for await (const piece of Bun.stdin.stream()) {
    buffer += decoder.decode(piece, { stream: true });
    let newline: number;
    while ((newline = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (!line) continue;
      let message: RpcMessage;
      try {
        message = JSON.parse(line) as RpcMessage;
      } catch {
        continue;
      }
      const answer = await handleMessage(message);
      if (answer) process.stdout.write(`${JSON.stringify(answer)}\n`);
    }
  }
}
