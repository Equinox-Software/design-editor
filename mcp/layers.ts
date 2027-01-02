// Tools that add, change and remove layers, tokens and components.

import { addNode, createComponent, deleteNode, setToken, updateNode } from "../src/core/editing/edit.ts";
import { boolArg, requiredText } from "./args.ts";
import { round } from "./describe.ts";
import { assignPathIds, change } from "./design-source.ts";
import { type Args, EDIT_INPUT, type Tool } from "./tool.ts";
import { findNode } from "../src/core/design/tree.ts";

function idOf(args: Args): string {
  const id = requiredText(args.id);
  if (!id) throw new Error("id is required");
  return id;
}

const NUMBER = { type: "number" };
const TEXT = { type: "string" };
const LAYER_INPUT = {
  name: TEXT,
  x: NUMBER,
  y: NUMBER,
  width: NUMBER,
  height: NUMBER,
  fill: TEXT,
  radius: NUMBER,
  opacity: NUMBER,
  visible: { type: "boolean" },
  text: TEXT,
  textColor: TEXT,
  fontSize: NUMBER,
  fontWeight: NUMBER,
  align: { type: "string", enum: ["left", "center", "right"] },
  border: { type: "object", description: "{ color, width }" },
  shadow: { type: "object", description: "{ x, y, blur, spread, color }" },
  stack: { type: "object", description: "{ dir: row|column, gap, pad, wrap? }" },
  link: { type: "object", description: "{ screen, state?, when?, or?: [{ screen, state?, when? }] }" },
  icon: { type: "string", description: 'Such as "mui Home filled" or "mdi:home".' },
  component: TEXT,
};

export const layerTools: Tool[] = [
  {
    name: "node_add",
    description:
      "Add a layer or a ready-made component such as button, input, card or dialog, inside `parent` or on the canvas. x and y are in the parent's space.",
    inputSchema: {
      type: "object",
      properties: {
        ...EDIT_INPUT,
        type: { type: "string", description: "frame, rect, ellipse, text, icon, image or a component id." },
        parent: { type: "string", description: "Node id; the canvas when left out." },
        index: { type: "integer", description: "Place among its siblings (default last)." },
        ...LAYER_INPUT,
        image: { type: "string", description: "Name of an embedded picture." },
      },
      required: ["type"],
    },
    run: (args) =>
      change(args, (doc) => {
        const { node, parentId } = addNode(doc, args);
        const parentName = parentId ? (findNode(doc.root, parentId)?.name ?? parentId) : null;
        assignPathIds(doc);
        const where = parentName ? `inside ${parentName}` : "on the canvas";
        return `Added ${node.type} "${node.name}" #${node.id} ${where} at ${round(node.x)}, ${round(node.y)} ${round(node.w)}×${round(node.h)}`;
      }),
  },
  {
    name: "node_update",
    description: "Change, move or reorder a layer. Only the given fields change; null removes border, shadow, stack or link.",
    inputSchema: {
      type: "object",
      properties: {
        ...EDIT_INPUT,
        id: TEXT,
        patch: { type: "object", description: "The fields to change, instead of passing them beside `id`." },
        ...LAYER_INPUT,
        background: { type: "string" },
        color: { type: "string" },
        parent: { type: "string", description: "Move into this node id; empty for the canvas." },
        index: { type: "integer" },
      },
      required: ["id"],
    },
    run: (args) =>
      change(args, (doc) => {
        const { node, changed } = updateNode(doc, idOf(args), args);
        return changed.length > 0 ? `Updated "${node.name}" #${node.id}: ${changed.join(", ")}` : `"${node.name}" #${node.id} is unchanged`;
      }),
  },
  {
    name: "node_delete",
    description: "Delete a layer with everything in it.",
    inputSchema: {
      type: "object",
      properties: {
        ...EDIT_INPUT,
        id: TEXT,
      },
      required: ["id"],
    },
    run: (args) =>
      change(args, (doc) => {
        const id = idOf(args);
        const { node, layers } = deleteNode(doc, id);
        return `Deleted ${node.type} "${node.name}" #${id}${layers > 1 ? ` (${layers} layers)` : ""}`;
      }),
  },
  {
    name: "token_set",
    description: "Set, change or remove a color that layers use as @name.",
    inputSchema: {
      type: "object",
      properties: {
        ...EDIT_INPUT,
        name: { type: "string", description: "Without the @." },
        value: { type: "string", description: "Such as #1976d2; null removes it." },
        remove: { type: "boolean" },
      },
      required: ["name"],
    },
    run: (args) =>
      change(args, (doc) => {
        const { name, value, removed } = setToken(doc, args.name, args.value, boolArg(args.remove));
        const unset = removed ? `Removed token ${name}` : `Token ${name} was not set`;
        return value === null ? unset : `Token ${name} = ${value}`;
      }),
  },
  {
    name: "component_create",
    description: "Make a layer a component others can copy: an existing one by `id`, or a new one from `spec`.",
    inputSchema: {
      type: "object",
      properties: {
        ...EDIT_INPUT,
        id: TEXT,
        name: { type: "string", description: "Default: the name of the layer." },
        parent: TEXT,
        type: TEXT,
        width: NUMBER,
        height: NUMBER,
        x: NUMBER,
        y: NUMBER,
        fill: TEXT,
        text: TEXT,
        spec: { type: "object", description: "The new layer, with the fields of node_add." },
      },
    },
    run: (args) =>
      change(args, (doc) => {
        const { node, name } = createComponent(doc, args);
        assignPathIds(doc);
        return `Made "${node.name}" #${node.id} the component "${name}"`;
      }),
  },
];
