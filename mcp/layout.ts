// Tools that check and change the layout.

import { unknownLineTexts } from "../src/core/checks/unknown-line-checks.ts";
import { computeLayout, type LayoutEntry } from "../src/core/geometry/layout.ts";
import type { DesignDoc } from "../src/core/design/model.ts";
import { optionalNumber, requiredText } from "./args.ts";
import { describeNode, formatTree, pathOf, rectText, round } from "./describe.ts";
import { change, loadDesign, nodeAt } from "./design-source.ts";
import { SCOPE_INPUT, scopeOf } from "./scope.ts";
import { DESIGN_INPUT, EDIT_INPUT, type Tool } from "./tool.ts";
import { boundsOf } from "../src/core/geometry/box.ts";
import { fitView } from "../src/core/geometry/camera.ts";
import { walkNodes } from "../src/core/design/tree.ts";

const intersects = (a: LayoutEntry, b: LayoutEntry): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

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
        problems.push(
          `${where} (#${node.id}) overflows its frame ${parent.name}: ${rectText(entry)} vs ${rectText(parentEntry)} - frames clip, so it gets cut off`,
        );
      }
    }

    for (const [property, value] of [
      ["fill", node.fill],
      ["textColor", node.textColor],
      ["border", node.border?.color ?? ""],
    ] as const) {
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

  warnings.push(...unknownLineTexts(doc));

  const lines = [
    `checked ${layout.size} nodes: ${problems.length} problem(s), ${warnings.length} warning(s)`,
    ...problems.map((line) => `PROBLEM ${line}`),
    ...warnings.map((line) => `warning ${line}`),
  ];
  if (problems.length === 0 && warnings.length === 0) lines.push("the layout is clean");
  return lines.join("\n");
}

export function placeNode(doc: DesignDoc, args: { id: string; x?: number; y?: number; width?: number; height?: number }): string {
  const node = nodeAt(doc, args.id);
  if (args.x !== undefined) node.x = args.x;
  if (args.y !== undefined) node.y = args.y;
  if (args.width !== undefined) node.w = Math.max(1, args.width);
  if (args.height !== undefined) node.h = Math.max(1, args.height);
  const entry = computeLayout(doc).get(node.id)!;
  return `${node.name} is now ${rectText(entry)} (local ${round(node.x)}, ${round(node.y)} ${round(node.w)}×${round(node.h)})`;
}

export function stackFrame(doc: DesignDoc, args: { id: string; direction: string; gap?: number; pad?: number }): string {
  const node = nodeAt(doc, args.id);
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
  const first = node.children.map((child) => computeLayout(doc).get(child.id)).find(Boolean);
  const done =
    direction === "none"
      ? `${node.name} is back to free layout`
      : `${node.name} stacks ${direction} (gap ${node.stack!.gap}, pad ${node.stack!.pad}) - ${rectText(entry)}`;
  return `${done}\n${first ? `first child ${first.node.name} at ${rectText(first)}` : ""}`;
}

export function fitDocument(doc: DesignDoc, width: number, height: number): string {
  if (!(width > 0) || !(height > 0)) throw new Error("width and height must be positive");
  const layout = computeLayout(doc);
  const view = fitView(doc, layout, width, height);
  const box = boundsOf([...layout.values()]);
  return [
    `viewport ${width}×${height}: zoom ${round(view.zoom)}, pan (${round(view.panX)}, ${round(view.panY)})`,
    box
      ? `design bounds ${round(box.w)}×${round(box.h)} - at zoom ${round(view.zoom)} that is ${round(box.w * view.zoom)}×${round(box.h * view.zoom)} on screen`
      : "empty design",
  ].join("\n");
}

export const layoutTools: Tool[] = [
  {
    name: "layout_compute",
    description:
      "The layers as a tree: name, type, node id and place on the canvas (width×height @ x, y), with stacks resolved. Use it to find ids, and for exact positions before writing markup or CSS. A large design shows its upper layers only: narrow it down.",
    inputSchema: {
      type: "object",
      properties: {
        ...DESIGN_INPUT,
        ...SCOPE_INPUT,
        kind: { type: "string", enum: ["frame", "rect", "ellipse", "text", "icon", "image"], description: "Only layers of this type, without the tree." },
      },
    },
    run: async (args) => formatTree(await loadDesign(args), scopeOf(args)),
  },
  {
    name: "layout_node",
    description: "Everything about one layer: position, size, style, stack, text and its direct children.",
    shorter: "Use layout_compute with `under` for what is in it.",
    inputSchema: {
      type: "object",
      properties: {
        ...DESIGN_INPUT,
        id: { type: "string" },
      },
      required: ["id"],
    },
    run: async (args) => describeNode(await loadDesign(args), requiredText(args.id)),
  },
  {
    name: "layout_check",
    description:
      "Problems of the layout: layers cut off by their frame, unknown @tokens, empty sizes, lines without effect, and overlapping siblings, which are often intended.",
    shorter: "Solve the first ones and check again, or use checks_run with `screen`.",
    inputSchema: { type: "object", properties: { ...DESIGN_INPUT } },
    run: async (args) => checkDesign(await loadDesign(args)),
  },
  {
    name: "layout_place",
    description: "Move or resize a layer. x and y are in its parent's space.",
    inputSchema: {
      type: "object",
      properties: {
        ...EDIT_INPUT,
        id: { type: "string" },
        x: { type: "number" },
        y: { type: "number" },
        width: { type: "number" },
        height: { type: "number" },
      },
      required: ["id"],
    },
    run: (args) =>
      change(args, (doc) =>
        placeNode(doc, {
          id: requiredText(args.id),
          x: optionalNumber(args.x),
          y: optionalNumber(args.y),
          width: optionalNumber(args.width),
          height: optionalNumber(args.height),
        }),
      ),
  },
  {
    name: "layout_stack",
    description: "Make a frame lay out its children as a row or column, or freely again. Gap and padding default to those it has, else 12 and 16.",
    inputSchema: {
      type: "object",
      properties: {
        ...EDIT_INPUT,
        id: { type: "string" },
        direction: { type: "string", enum: ["row", "column", "none"] },
        gap: { type: "number", minimum: 0 },
        pad: { type: "number", minimum: 0 },
      },
      required: ["id", "direction"],
    },
    run: (args) =>
      change(args, (doc) =>
        stackFrame(doc, { id: requiredText(args.id), direction: requiredText(args.direction), gap: optionalNumber(args.gap), pad: optionalNumber(args.pad) }),
      ),
  },
  {
    name: "layout_fit",
    description: "Zoom and pan that show the whole design in a viewport of this size.",
    inputSchema: {
      type: "object",
      properties: {
        ...DESIGN_INPUT,
        width: { type: "number" },
        height: { type: "number" },
      },
      required: ["width", "height"],
    },
    run: async (args) => fitDocument(await loadDesign(args), Number(args.width), Number(args.height)),
  },
];
