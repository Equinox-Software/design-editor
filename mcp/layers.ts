// Tools that add, change and remove layers, tokens and components.

import { findNode } from "../src/core/design/model.ts";
import { addNode, createComponent, deleteNode, setToken, updateNode } from "../src/core/editing/edit.ts";
import { boolArg, requiredText } from "./args.ts";
import { round } from "./describe.ts";
import { assignPathIds, change, withDesign } from "./design-source.ts";
import { type Args, EDIT_INPUT, type Tool } from "./tool.ts";

function idOf(args: Args): string {
  const id = requiredText(args.id);
  if (!id) throw new Error("id is required");
  return id;
}

export const layerTools: Tool[] = [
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
        link: {
          type: "object",
          description: "{ screen, state?, when?, or?: [{ screen, state?, when? }] } navigation target; `when` is the condition, `or` the other outcomes.",
        },
        image: { type: "string", description: "Name of an embedded picture (image-data) to show." },
      },
      required: ["type"],
    },
    run: (args) =>
      change(args, (doc) => {
        const { node, parentId } = addNode(doc, args);
        const parentName = parentId ? (findNode(doc.root, parentId)?.name ?? parentId) : null;
        assignPathIds(doc);
        const where = parentName ? `inside ${parentName}` : "on the canvas";
        return withDesign(
          `Added ${node.type} "${node.name}" #${node.id} ${where} at ${round(node.x)}, ${round(node.y)} ${round(node.w)}×${round(node.h)}`,
          doc,
        );
      }),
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
    run: (args) =>
      change(args, (doc) => {
        const { node, changed } = updateNode(doc, idOf(args), args);
        return withDesign(changed.length > 0 ? `Updated "${node.name}" #${node.id}: ${changed.join(", ")}` : `"${node.name}" #${node.id} is unchanged`, doc);
      }),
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
    run: (args) =>
      change(args, (doc) => {
        const id = idOf(args);
        const { node, layers } = deleteNode(doc, id);
        return withDesign(`Deleted ${node.type} "${node.name}" #${id}${layers > 1 ? ` (${layers} layers)` : ""}`, doc);
      }),
  },
  {
    name: "token_set",
    description:
      "Set, change or remove (value null or remove true) a color token on the document and return the updated design. Layers can reference it as @name.",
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
    run: (args) =>
      change(args, (doc) => {
        const { name, value, removed } = setToken(doc, args.name, args.value, boolArg(args.remove));
        const unset = removed ? `Removed token ${name}` : `Token ${name} was not set`;
        return withDesign(value === null ? unset : `Token ${name} = ${value}`, doc);
      }),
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
    run: (args) =>
      change(args, (doc) => {
        const { node, name } = createComponent(doc, args);
        assignPathIds(doc);
        return withDesign(`Made "${node.name}" #${node.id} the component "${name}"`, doc);
      }),
  },
];
