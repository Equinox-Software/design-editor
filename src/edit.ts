// Pure document editing operations shared by the MCP editing tools (and
// available to any other agent surface). Everything works on a DesignDoc and
// validates values the same way the editor's model does.

import { createNode, findNode, findParent, insertNode, removeNode, type Border, type BoxShadow, type DesignDoc, type DesignNode, type IconRef, type NodeLink, type NodeType, type ScreenMeta, type StackLayout } from "./model.ts";
import { componentObstacle, freeComponentName } from "./instances.ts";
import { createComponentLayer, COMPONENTS, type ComponentId } from "./components.ts";
import { parseIconRef } from "./icons.ts";
import { messagesToJson, messagesToProperties } from "./i18n.ts";

const NODE_TYPES: NodeType[] = ["frame", "rect", "ellipse", "text", "icon", "image"];
const COMPONENT_IDS = new Set<string>(COMPONENTS);

type Loose = Record<string, unknown>;

const isObject = (value: unknown): value is Loose => value !== null && typeof value === "object" && !Array.isArray(value);

function numberValue(value: unknown, field: string): number {
  const number = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : Number.NaN;
  if (!Number.isFinite(number)) throw new Error(`${field} must be a number`);
  return number;
}

function stringValue(value: unknown, field: string): string {
  if (typeof value !== "string") throw new Error(`${field} must be a string`);
  return value;
}

function parseNodeType(value: unknown): NodeType {
  if (typeof value !== "string" || !NODE_TYPES.includes(value as NodeType)) {
    throw new Error(`type must be one of ${NODE_TYPES.join(", ")}`);
  }
  return value as NodeType;
}

function parseBorder(value: unknown): Border | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (!isObject(value)) throw new Error("border must be { color, width } or null");
  const color = stringValue(value.color, "border.color");
  const width = value.width === undefined ? 1 : numberValue(value.width, "border.width");
  if (width < 0) throw new Error("border.width must be at least 0");
  return { color, width };
}

function parseShadow(value: unknown): BoxShadow | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (!isObject(value)) throw new Error("shadow must be { x, y, blur, spread, color } or null");
  const x = numberValue(value.x ?? 0, "shadow.x");
  const y = numberValue(value.y ?? 0, "shadow.y");
  const blur = numberValue(value.blur ?? 0, "shadow.blur");
  const spread = numberValue(value.spread ?? 0, "shadow.spread");
  const color = stringValue(value.color, "shadow.color");
  if (blur < 0) throw new Error("shadow.blur must be at least 0");
  return { x, y, blur, spread, color };
}

function parseStack(value: unknown): StackLayout | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (!isObject(value)) throw new Error("stack must be { dir, gap, pad } or null");
  const dir = value.dir === "row" || value.dir === "column" ? value.dir : null;
  if (!dir) throw new Error('stack.dir must be "row" or "column"');
  const gap = numberValue(value.gap ?? 0, "stack.gap");
  const pad = numberValue(value.pad ?? 0, "stack.pad");
  if (gap < 0 || pad < 0) throw new Error("stack.gap and stack.pad must be at least 0");
  return { dir, gap, pad, ...(value.wrap === true ? { wrap: true } : {}) };
}

function parseLink(value: unknown): NodeLink | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (!isObject(value)) throw new Error("link must be { screen, state? } or null");
  const screen = stringValue(value.screen, "link.screen").trim();
  if (!screen) throw new Error("link.screen must not be empty");
  const state = value.state === undefined || value.state === null ? undefined : String(value.state).trim() || undefined;
  return state ? { screen, state } : { screen };
}

function parseScreen(value: unknown): ScreenMeta | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (!isObject(value)) throw new Error("screen must be { id?, state?, start? } or null");
  const meta: ScreenMeta = {};
  if (value.id !== undefined) meta.id = value.id === null ? undefined : String(value.id).trim() || undefined;
  if (value.state !== undefined) meta.state = value.state === null ? undefined : String(value.state).trim() || undefined;
  if (value.start !== undefined) meta.start = value.start === true;
  return meta;
}

function parseIcon(value: unknown): IconRef | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value === "string") {
    const ref = parseIconRef(value);
    if (!ref) throw new Error(`invalid icon "${value}"`);
    return ref;
  }
  if (!isObject(value)) throw new Error("icon must be a name or an icon reference object");
  const library = value.library;
  if (library === "mui") {
    const name = stringValue(value.name, "icon.name");
    const variant = value.variant === undefined ? undefined : String(value.variant);
    return variant ? { library: "mui", name, variant } : { library: "mui", name };
  }
  if (library === "iconify") {
    return { library: "iconify", set: stringValue(value.set, "icon.set"), name: stringValue(value.name, "icon.name") };
  }
  throw new Error('icon.library must be "mui" or "iconify"');
}

interface AppliedPatch {
  changed: string[];
  parentId?: string | null | undefined;
  hasParent?: boolean;
  index?: number | undefined;
  hasIndex?: boolean;
}

/** Applies the editable node fields of a patch; returns which properties changed. */
export function applyNodePatch(node: DesignNode, input: Loose): AppliedPatch {
  const result: AppliedPatch = { changed: [] };
  const patch: Loose = { ...input };
  if (isObject(patch.patch)) Object.assign(patch, patch.patch);
  if (isObject(patch.changes)) Object.assign(patch, patch.changes);
  if (isObject(patch.fields)) Object.assign(patch, patch.fields);
  delete patch.patch;
  delete patch.changes;
  delete patch.fields;
  delete patch.design;
  delete patch.path;
  delete patch.id;

  if (patch.parent !== undefined || patch.parentId !== undefined || patch.into !== undefined) {
    const raw = patch.parent ?? patch.parentId ?? patch.into;
    result.hasParent = true;
    result.parentId = raw === null || raw === "" ? null : stringValue(raw, "parent");
    result.changed.push("parent");
  }
  if (patch.index !== undefined) {
    result.hasIndex = true;
    result.index = Math.trunc(numberValue(patch.index, "index"));
    result.changed.push("index");
  }

  const set = (field: string, value: unknown): void => {
    if (value === undefined) return;
    if (JSON.stringify((node as unknown as Loose)[field]) === JSON.stringify(value)) return;
    (node as unknown as Loose)[field] = value;
    if (!result.changed.includes(field)) result.changed.push(field);
  };
  const remove = (field: string): void => {
    if ((node as unknown as Loose)[field] === undefined) return;
    delete (node as unknown as Loose)[field];
    if (!result.changed.includes(field)) result.changed.push(field);
  };

  if (patch.type !== undefined) set("type", parseNodeType(patch.type));
  if (patch.name !== undefined) set("name", stringValue(patch.name, "name"));
  if (patch.x !== undefined) set("x", numberValue(patch.x, "x"));
  if (patch.y !== undefined) set("y", numberValue(patch.y, "y"));
  if (patch.width !== undefined || patch.w !== undefined) set("w", Math.max(1, numberValue(patch.width ?? patch.w, "width")));
  if (patch.height !== undefined || patch.h !== undefined) set("h", Math.max(1, numberValue(patch.height ?? patch.h, "height")));
  if (patch.fill !== undefined) set("fill", stringValue(patch.fill, "fill"));
  if (patch.background !== undefined) set("fill", stringValue(patch.background, "background"));
  if (patch.color !== undefined) {
    if (node.type === "text" || node.type === "icon") set("textColor", stringValue(patch.color, "color"));
    else set("fill", stringValue(patch.color, "color"));
  }
  if (patch.radius !== undefined) set("radius", Math.max(0, numberValue(patch.radius, "radius")));
  if (patch.opacity !== undefined) set("opacity", Math.max(0, Math.min(1, numberValue(patch.opacity, "opacity"))));
  if (patch.visible !== undefined) set("visible", patch.visible !== false);
  if (patch.text !== undefined) set("text", stringValue(patch.text, "text"));
  if (patch.fontSize !== undefined) set("fontSize", Math.max(1, numberValue(patch.fontSize, "fontSize")));
  if (patch.fontWeight !== undefined) set("fontWeight", Math.round(numberValue(patch.fontWeight, "fontWeight")));
  if (patch.textColor !== undefined) set("textColor", stringValue(patch.textColor, "textColor"));
  if (patch.align !== undefined) {
    if (patch.align !== "left" && patch.align !== "center" && patch.align !== "right") throw new Error('align must be "left", "center" or "right"');
    set("align", patch.align);
  }
  if (patch.border !== undefined) {
    const border = parseBorder(patch.border);
    if (border === null) {
      if (node.border !== null) {
        node.border = null;
        result.changed.push("border");
      }
    } else if (border) set("border", border);
  }
  if (patch.shadow !== undefined) {
    const shadow = parseShadow(patch.shadow);
    if (shadow === null) remove("shadow");
    else if (shadow) set("shadow", shadow);
  }
  if (patch.component !== undefined) {
    if (patch.component === null || patch.component === "") remove("component");
    else set("component", stringValue(patch.component, "component"));
  }
  if (patch.stack !== undefined) {
    const stack = parseStack(patch.stack);
    if (stack === null) set("stack", null);
    else if (stack) set("stack", stack);
  }
  if (patch.link !== undefined) {
    const link = parseLink(patch.link);
    if (link === null) remove("link");
    else if (link) set("link", link);
  }
  if (patch.icon !== undefined) {
    const icon = parseIcon(patch.icon);
    if (icon === null) remove("icon");
    else if (icon) set("icon", icon);
  }
  if (patch.image !== undefined) {
    if (patch.image === null || patch.image === "") remove("image");
    else set("image", stringValue(patch.image, "image"));
  }
  if (patch.screen !== undefined) {
    const screen = parseScreen(patch.screen);
    if (screen === null) remove("screen");
    else if (screen) set("screen", screen);
  }
  if (patch.jsonforms !== undefined) {
    if (patch.jsonforms === null) remove("jsonforms");
    else if (isObject(patch.jsonforms)) set("jsonforms", structuredClone(patch.jsonforms));
  }
  if (patch.formSchema !== undefined) {
    if (patch.formSchema === null) remove("formSchema");
    else set("formSchema", structuredClone(patch.formSchema));
  }
  if (patch.resize !== undefined) {
    if (patch.resize === null) remove("resize");
    else if (isObject(patch.resize)) set("resize", structuredClone(patch.resize));
  }
  if (patch.hideOn !== undefined) {
    if (patch.hideOn === null) remove("hideOn");
    else if (Array.isArray(patch.hideOn)) set("hideOn", patch.hideOn.filter((entry): entry is "phone" | "tablet" | "desktop" => entry === "phone" || entry === "tablet" || entry === "desktop"));
  }
  if (patch.source !== undefined) {
    if (patch.source === null) remove("source");
    else set("source", stringValue(patch.source, "source"));
  }
  if (patch.selector !== undefined) {
    if (patch.selector === null) remove("selector");
    else set("selector", stringValue(patch.selector, "selector"));
  }
  if (patch.liveUrl !== undefined) {
    if (patch.liveUrl === null) remove("liveUrl");
    else set("liveUrl", stringValue(patch.liveUrl, "liveUrl"));
  }
  return result;
}

export interface AddedNode {
  node: DesignNode;
  parentId: string | null;
}

/** Adds a layer from a spec to the root or inside a parent frame. */
export function addNode(doc: DesignDoc, spec: Loose): AddedNode {
  const rawType = spec.type ?? spec.kind;
  const componentId = typeof spec.component === "string" && COMPONENT_IDS.has(spec.component) && (rawType === undefined || !NODE_TYPES.includes(String(rawType) as NodeType))
    ? (spec.component as ComponentId)
    : typeof rawType === "string" && COMPONENT_IDS.has(rawType) && !NODE_TYPES.includes(rawType as NodeType)
      ? (rawType as ComponentId)
      : null;
  let node: DesignNode;
  if (componentId) {
    node = createComponentLayer(componentId);
  } else {
    if (rawType === undefined) throw new Error("type is required (frame, rect, ellipse, text, icon, image, or a component id)");
    const type = parseNodeType(rawType);
    node = createNode(type);
    if (type === "icon" && spec.icon === undefined) node.icon = { library: "mui", name: "Star", variant: "filled" };
  }
  const parentRaw = spec.parent ?? spec.parentId ?? spec.into;
  const parentId = parentRaw === undefined || parentRaw === null || parentRaw === "" ? null : stringValue(parentRaw, "parent");
  if (parentId !== null && !findNode(doc.root, parentId)) throw new Error(`no node with id ${parentId}`);
  const patch: Loose = { ...spec };
  delete patch.type;
  delete patch.kind;
  delete patch.parent;
  delete patch.parentId;
  delete patch.into;
  delete patch.index;
  delete patch.design;
  delete patch.path;
  if (componentId) delete patch.component;
  applyNodePatch(node, patch);
  const index = spec.index === undefined ? undefined : Math.trunc(numberValue(spec.index, "index"));
  insertNode(doc, node, parentId, index);
  return { node, parentId };
}

export interface UpdatedNode {
  node: DesignNode;
  changed: string[];
}

/** Changes fields of one node, optionally moving it to another parent/index. */
export function updateNode(doc: DesignDoc, id: string, patch: Loose): UpdatedNode {
  const node = findNode(doc.root, id);
  if (!node) throw new Error(`no node with id ${id}`);
  const oldParent = findParent(doc.root, id);
  const { changed, hasParent, parentId, hasIndex, index } = applyNodePatch(node, patch);
  if (hasParent || hasIndex) {
    const targetParent = hasParent ? parentId ?? null : oldParent ? oldParent.id : null;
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
  let layers = 0;
  const count = (entry: DesignNode): void => {
    layers += 1;
    for (const child of entry.children) count(child);
  };
  count(node);
  removeNode(doc, id);
  return { node, layers };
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

/** Turns an existing layer (or a spec inside a parent) into a reusable component master. */
export function createComponent(doc: DesignDoc, args: Loose): ComponentResult {
  let node: DesignNode | null = null;
  const idRaw = args.id ?? args.node;
  if (typeof idRaw === "string" && idRaw.trim()) {
    node = findNode(doc.root, idRaw.trim());
    if (!node) throw new Error(`no node with id ${idRaw}`);
  } else if (isObject(args.spec) || args.type !== undefined) {
    const spec: Loose = isObject(args.spec) ? { ...args.spec } : { ...args };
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
  if (obstacle) throw new Error(obstacle);
  const name = freeComponentName(doc, typeof args.name === "string" && args.name.trim() ? args.name.trim() : node.name);
  node.master = name;
  return { node, name };
}

/** Exports the JSONForms messages of a design as messages.json or messages.properties. */
export function exportI18n(doc: DesignDoc, format = "json"): string {
  const messages = doc.jsonforms?.messages;
  if (!messages || Object.keys(messages).length === 0) {
    throw new Error("the design has no i18n messages - add them in the JSONForms tab or import a form with messages");
  }
  const normalized = format.trim().toLowerCase();
  if (["json", "messages.json", "react", "react-intl", "intl"].includes(normalized)) return messagesToJson(messages);
  if (["properties", "messages.properties", "java", "tabris", "bundle", "resource"].includes(normalized)) return messagesToProperties(messages);
  throw new Error(`unknown i18n format "${format}" - use json or properties`);
}
