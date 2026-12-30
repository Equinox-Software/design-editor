// Pure document editing operations shared by the MCP editing tools (and
// available to any other agent surface). Everything works on a DesignDoc and
// validates values the same way the editor's model does.

import { COMPONENTS, type ComponentId } from "../components/components.ts";
import { createComponentLayer } from "../components/component-layers.ts";
import { type ComponentObstacle, componentObstacle, freeComponentName } from "../components/instances.ts";
import { createNode, type DesignDoc, type DesignNode } from "../design/model.ts";
import { findNode, findParent, insertNode, removeNode, subtree } from "../design/tree.ts";
import { isObject, type JsonObject } from "../../shared/json.ts";
import { isNodeType, isOneOf } from "../format/words.ts";
import { applyNodePatch } from "./node-patch.ts";
import { numberValue, parseNodeType, stringValue } from "./node-values.ts";
import { DEFAULT_ICON } from "../icons/icon-ref.ts";

export interface AddedNode {
  node: DesignNode;
  parentId: string | null;
}

/** The catalog component a spec asks for, by its type or beside it. */
function componentIn(spec: JsonObject, type: unknown): ComponentId | null {
  if (isNodeType(type as string)) return null;
  return [spec.component, type].find((word): word is ComponentId => isOneOf(COMPONENTS, word as string)) ?? null;
}

function plainLayer(rawType: unknown, hasIcon: boolean): DesignNode {
  if (rawType === undefined) throw new Error("type is required (frame, rect, ellipse, text, icon, image, or a component id)");
  const node = createNode(parseNodeType(rawType));
  if (node.type === "icon" && !hasIcon) node.icon = DEFAULT_ICON;
  return node;
}

/** Adds a layer from a spec to the root or inside a parent frame. */
export function addNode(doc: DesignDoc, spec: JsonObject): AddedNode {
  const { type, kind, parent, parentId: parentIdRaw, into, index, component, ...fields } = spec;
  const rawType = type ?? kind;
  const componentId = componentIn(spec, rawType);
  const node = componentId ? createComponentLayer(componentId) : plainLayer(rawType, spec.icon !== undefined);
  const wanted = parent ?? parentIdRaw ?? into ?? "";
  const parentId = wanted === "" ? null : stringValue(wanted, "parent");
  if (parentId !== null && !findNode(doc.root, parentId)) throw new Error(`no node with id ${parentId}`);
  applyNodePatch(node, componentId ? fields : { ...fields, component });
  insertNode(doc, node, parentId, index === undefined ? undefined : Math.trunc(numberValue(index, "index")));
  return { node, parentId };
}

export interface UpdatedNode {
  node: DesignNode;
  changed: string[];
}

/** Changes fields of one node, optionally moving it to another parent/index. */
export function updateNode(doc: DesignDoc, id: string, patch: JsonObject): UpdatedNode {
  const node = findNode(doc.root, id);
  if (!node) throw new Error(`no node with id ${id}`);
  const oldParent = findParent(doc.root, id);
  const { changed, hasParent, parentId, hasIndex, index } = applyNodePatch(node, patch);
  if (hasParent || hasIndex) {
    const targetParent = hasParent ? (parentId ?? null) : oldParent ? oldParent.id : null;
    if (targetParent !== null && !findNode(doc.root, targetParent)) throw new Error(`no node with id ${targetParent}`);
    if (targetParent === id || (targetParent !== null && findNode(node.children, targetParent))) {
      throw new Error("a layer cannot be moved into itself or one of its children");
    }
    const currentParentId = oldParent ? oldParent.id : null;
    if (targetParent !== currentParentId || hasIndex) {
      removeNode(doc, id);
      insertNode(doc, node, targetParent, hasIndex ? index : undefined);
    }
  }
  return { node, changed };
}

export interface DeletedNode {
  node: DesignNode;
  layers: number;
}

/** Removes a node and its subtree. */
export function deleteNode(doc: DesignDoc, id: string): DeletedNode {
  const node = findNode(doc.root, id);
  if (!node) throw new Error(`no node with id ${id}`);
  removeNode(doc, id);
  return { node, layers: subtree(node).length };
}

export interface TokenResult {
  name: string;
  value: string | null;
  removed: boolean;
}

/** Sets, changes or removes a color token. */
export function setToken(doc: DesignDoc, rawName: unknown, rawValue: unknown, remove = false): TokenResult {
  const name = stringValue(rawName, "name").trim().replace(/^@/, "");
  if (!name || /\s/.test(name)) throw new Error("token name must be non-empty and have no spaces");
  if (remove || rawValue === null || rawValue === undefined || rawValue === "") {
    const existed = doc.tokens[name] !== undefined;
    delete doc.tokens[name];
    return { name, value: null, removed: existed };
  }
  const value = typeof rawValue === "string" ? rawValue.trim() : String(rawValue);
  if (!value || /[\r\n]/.test(value)) throw new Error("token value must be a non-empty single-line value");
  doc.tokens[name] = value;
  return { name, value, removed: false };
}

export interface ComponentResult {
  node: DesignNode;
  name: string;
}

const OBSTACLES: Record<ComponentObstacle, string> = {
  "is-screen": "A screen cannot be a component - pick a layer inside it",
  "in-copy": "This layer is part of a copy already",
  "is-component": "This layer is a component already",
};

/** Turns an existing layer (or a spec inside a parent) into a reusable component master. */
export function createComponent(doc: DesignDoc, args: JsonObject): ComponentResult {
  let node: DesignNode | null;
  const idRaw = args.id ?? args.node;
  if (typeof idRaw === "string" && idRaw.trim()) {
    node = findNode(doc.root, idRaw.trim());
    if (!node) throw new Error(`no node with id ${idRaw}`);
  } else if (isObject(args.spec) || args.type !== undefined) {
    const spec: JsonObject = isObject(args.spec) ? { ...args.spec } : { ...args };
    if (args.parent !== undefined) spec.parent = args.parent;
    if (args.parentId !== undefined) spec.parentId = args.parentId;
    if (args.into !== undefined) spec.into = args.into;
    if (typeof args.name === "string" && args.name.trim() && spec.name === undefined) spec.name = args.name.trim();
    for (const control of ["id", "node", "name", "design", "path", "spec"]) delete spec[control];
    node = addNode(doc, spec).node;
  } else {
    throw new Error("pass id (the layer to make a component) or a layer spec with type");
  }
  const obstacle = componentObstacle(doc, node.id);
  if (obstacle) throw new Error(OBSTACLES[obstacle]);
  const name = freeComponentName(doc, typeof args.name === "string" && args.name.trim() ? args.name.trim() : node.name);
  node.master = name;
  return { node, name };
}
