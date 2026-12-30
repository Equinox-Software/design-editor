// Pure document editing operations shared by the MCP editing tools (and
// available to any other agent surface). Everything works on a DesignDoc and
// validates values the same way the editor's model does.

import { createComponentLayer } from "../components/component-layers.ts";
import {
  createNode,
  type Border,
  type BoxShadow,
  type ComponentProperty,
  type DesignDoc,
  type DesignNode,
  type IconRef,
  type NodeLink,
  type NodeType,
  type ScreenMeta,
  type SizingMode,
  type StackLayout,
  type TextRun,
} from "../design/model.ts";
import type { Outcome } from "../flow/flow.ts";
import { messageFile, sourceLanguage, targetLanguages, textRows } from "../texts/translations.ts";
import { type ComponentObstacle, componentObstacle, freeComponentName } from "../components/instances.ts";
import { COMPONENTS, type ComponentId } from "../components/components.ts";
import { DEFAULT_ICON, parseIconRef } from "../icons/icons.ts";
import { isMuiVariant, MUI_VARIANTS, muiIcon } from "../icons/mui-icons.ts";
import { findNode, findParent, insertNode, removeNode } from "../design/tree.ts";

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
  const result: StackLayout = { dir, gap, pad, ...(value.wrap === true ? { wrap: true } : {}) };
  if (value.align !== undefined) {
    if (!["start", "center", "end", "stretch"].includes(String(value.align))) throw new Error("stack.align must be start, center, end or stretch");
    result.align = value.align as StackLayout["align"];
  }
  if (value.justify !== undefined) {
    if (!["start", "center", "end", "between"].includes(String(value.justify))) throw new Error("stack.justify must be start, center, end or between");
    result.justify = value.justify as StackLayout["justify"];
  }
  for (const side of ["padTop", "padRight", "padBottom", "padLeft"] as const) {
    if (value[side] === undefined || value[side] === null) continue;
    const amount = numberValue(value[side], `stack.${side}`);
    if (amount < 0) throw new Error(`stack.${side} must be at least 0`);
    result[side] = amount;
  }
  return result;
}

const SIZING_MODES: readonly SizingMode[] = ["fixed", "fill", "hug"];

function parseSizing(value: unknown): DesignNode["sizing"] | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  let x: SizingMode = "fixed";
  let y: SizingMode = "fixed";
  if (typeof value === "string") {
    const parts = value.trim().split(/\s+/).filter(Boolean);
    if (parts.length < 1 || parts.length > 2) throw new Error('sizing must be "fixed", "fill" or "hug", optionally twice');
    for (const part of parts) if (!SIZING_MODES.includes(part as SizingMode)) throw new Error(`unknown sizing mode "${part}"`);
    x = parts[0] as SizingMode;
    y = (parts[1] ?? "fixed") as SizingMode;
  } else if (isObject(value)) {
    for (const [axis, raw] of [
      ["x", value.x],
      ["y", value.y],
    ] as const) {
      if (raw === undefined || raw === null) continue;
      if (!SIZING_MODES.includes(raw as SizingMode)) throw new Error(`unknown sizing mode "${String(raw)}"`);
      if (axis === "x") x = raw as SizingMode;
      else y = raw as SizingMode;
    }
  } else {
    throw new Error("sizing must be a mode string or { x, y }");
  }
  const result: NonNullable<DesignNode["sizing"]> = {};
  if (x !== "fixed") result.x = x;
  if (y !== "fixed") result.y = y;
  return result.x || result.y ? result : null;
}

function parseRuns(value: unknown): TextRun[] | null {
  if (value === null) return null;
  if (!Array.isArray(value)) throw new Error("runs must be a list of { text, bold?, color?, link? }");
  const runs: TextRun[] = [];
  for (const entry of value) {
    if (!isObject(entry) || typeof entry.text !== "string") throw new Error("each run needs a text string");
    runs.push({
      text: entry.text,
      ...(entry.bold === true ? { bold: true } : {}),
      ...(typeof entry.color === "string" ? { color: entry.color } : {}),
      ...(typeof entry.link === "string" ? { link: entry.link } : {}),
      ...(typeof entry.fontFamily === "string" ? { fontFamily: entry.fontFamily } : {}),
    });
  }
  return runs.length > 0 ? runs : null;
}

function parseImageCrop(value: unknown): DesignNode["imageCrop"] | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  let parts: number[];
  if (typeof value === "string") parts = value.trim().split(/\s+/).map(Number);
  else if (isObject(value))
    parts = [
      numberValue(value.x, "imageCrop.x"),
      numberValue(value.y, "imageCrop.y"),
      numberValue(value.w, "imageCrop.w"),
      numberValue(value.h, "imageCrop.h"),
    ];
  else throw new Error("imageCrop must be { x, y, w, h } or null");
  if (parts.length !== 4 || parts.some((part) => !Number.isFinite(part))) throw new Error("imageCrop needs four numbers x y w h");
  const [x, y, w, h] = parts;
  if (x < 0 || y < 0 || w <= 0 || h <= 0 || x + w > 1.0001 || y + h > 1.0001) throw new Error("imageCrop must stay inside the image (0..1)");
  return { x, y, w, h };
}

function parseComponentProperties(value: unknown): ComponentProperty[] | null {
  if (value === null) return null;
  if (!Array.isArray(value)) throw new Error("properties must be a list of component property objects");
  const properties: ComponentProperty[] = [];
  for (const entry of value) {
    if (!isObject(entry) || typeof entry.name !== "string" || !entry.name) throw new Error("a component property needs a name");
    if (!["text", "image", "color", "boolean", "size"].includes(String(entry.type))) throw new Error(`unknown component property type "${String(entry.type)}"`);
    if (entry.options !== undefined && (!Array.isArray(entry.options) || !entry.options.every((option) => typeof option === "string")))
      throw new Error("property options must be a list of strings");
    properties.push({
      name: entry.name,
      type: entry.type as ComponentProperty["type"],
      ...(typeof entry.part === "string" ? { part: entry.part } : {}),
      ...(typeof entry.field === "string" ? { field: entry.field } : {}),
      ...(typeof entry.default === "string" || typeof entry.default === "number" || typeof entry.default === "boolean" ? { default: entry.default } : {}),
      ...(Array.isArray(entry.options) ? { options: entry.options } : {}),
      ...(isObject(entry.values)
        ? {
            values: Object.fromEntries(
              Object.entries(entry.values).filter(([, item]) => typeof item === "string" || typeof item === "number" || typeof item === "boolean"),
            ) as Record<string, string | number | boolean>,
          }
        : {}),
    });
  }
  return properties.length > 0 ? properties : null;
}

function parseOutcome(value: unknown): Outcome {
  if (!isObject(value)) throw new Error("link must be { screen, state?, when?, or? } or null");
  const screen = stringValue(value.screen, "link.screen").trim();
  if (!screen) throw new Error("link.screen must not be empty");
  const state = String(value.state ?? "").trim();
  const when = String(value.when ?? "").trim();
  return { screen, ...(state ? { state } : {}), ...(when ? { when } : {}) };
}

function parseLink(value: unknown): NodeLink | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const first = parseOutcome(value);
  const others = (value as { or?: unknown }).or;
  if (others === undefined || others === null) return first;
  if (!Array.isArray(others)) throw new Error("link.or must be a list of { screen, state?, when? }");
  return others.length > 0 ? { ...first, or: others.map(parseOutcome) } : first;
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
    if (value.variant !== undefined && !isMuiVariant(value.variant)) throw new Error(`icon.variant must be one of ${MUI_VARIANTS.join(", ")}`);
    return muiIcon(name, value.variant);
  }
  if (library === "iconify" || library === undefined) {
    return { set: stringValue(value.set, "icon.set"), name: stringValue(value.name, "icon.name") };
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

  const parent = [patch.parent, patch.parentId, patch.into].find((value) => value !== undefined);
  if (parent !== undefined) {
    result.hasParent = true;
    result.parentId = parent === null || parent === "" ? null : stringValue(parent, "parent");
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
  if (patch.fontFamily !== undefined) {
    if (patch.fontFamily === null || patch.fontFamily === "") remove("fontFamily");
    else set("fontFamily", stringValue(patch.fontFamily, "fontFamily"));
  }
  if (patch.lineHeight !== undefined) {
    if (patch.lineHeight === null) remove("lineHeight");
    else {
      const value = numberValue(patch.lineHeight, "lineHeight");
      if (!(value > 0)) throw new Error("lineHeight must be positive");
      set("lineHeight", value);
    }
  }
  if (patch.letterSpacing !== undefined) {
    if (patch.letterSpacing === null) remove("letterSpacing");
    else set("letterSpacing", numberValue(patch.letterSpacing, "letterSpacing"));
  }
  if (patch.runs !== undefined) {
    const runs = parseRuns(patch.runs);
    if (runs === null) remove("runs");
    else set("runs", runs);
  }
  if (patch.sizing !== undefined) {
    const sizing = parseSizing(patch.sizing);
    if (sizing === null) remove("sizing");
    else if (sizing) set("sizing", sizing);
  }
  if (patch.minW !== undefined) {
    if (patch.minW === null) remove("minW");
    else set("minW", Math.max(0, numberValue(patch.minW, "minW")));
  }
  if (patch.maxW !== undefined) {
    if (patch.maxW === null) remove("maxW");
    else set("maxW", Math.max(0, numberValue(patch.maxW, "maxW")));
  }
  if (patch.minH !== undefined) {
    if (patch.minH === null) remove("minH");
    else set("minH", Math.max(0, numberValue(patch.minH, "minH")));
  }
  if (patch.maxH !== undefined) {
    if (patch.maxH === null) remove("maxH");
    else set("maxH", Math.max(0, numberValue(patch.maxH, "maxH")));
  }
  if (patch.clip !== undefined) {
    if (patch.clip === null) remove("clip");
    else if (typeof patch.clip !== "boolean") throw new Error("clip must be a boolean or null");
    else set("clip", patch.clip);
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
  if (patch.imageFit !== undefined) {
    if (patch.imageFit === null || patch.imageFit === "contain") remove("imageFit");
    else if (!["contain", "cover", "fill"].includes(String(patch.imageFit))) throw new Error('imageFit must be "contain", "cover" or "fill"');
    else set("imageFit", patch.imageFit);
  }
  if (patch.imageFocus !== undefined) {
    if (patch.imageFocus === null) remove("imageFocus");
    else {
      if (!isObject(patch.imageFocus)) throw new Error("imageFocus must be { x, y } in 0..1");
      const x = numberValue(patch.imageFocus.x, "imageFocus.x");
      const y = numberValue(patch.imageFocus.y, "imageFocus.y");
      if (x < 0 || x > 1 || y < 0 || y > 1) throw new Error("imageFocus values must be between 0 and 1");
      if (x === 0.5 && y === 0.5) remove("imageFocus");
      else set("imageFocus", { x, y });
    }
  }
  if (patch.imageCrop !== undefined) {
    const crop = parseImageCrop(patch.imageCrop);
    if (crop === null) remove("imageCrop");
    else if (crop) set("imageCrop", crop);
  }
  if (patch.properties !== undefined) {
    const properties = parseComponentProperties(patch.properties);
    if (properties === null) remove("properties");
    else if (properties) set("properties", properties);
  }
  if (patch.props !== undefined) {
    if (patch.props === null) remove("props");
    else {
      if (!isObject(patch.props)) throw new Error("props must be an object of text, number or boolean values");
      const props: Record<string, string | number | boolean> = {};
      for (const [name, value] of Object.entries(patch.props)) {
        if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") props[name] = value;
      }
      if (Object.keys(props).length > 0) set("props", props);
      else remove("props");
    }
  }
  if (patch.slot !== undefined) {
    if (patch.slot === null || patch.slot === "") remove("slot");
    else set("slot", stringValue(patch.slot, "slot"));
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
    else if (Array.isArray(patch.hideOn))
      set(
        "hideOn",
        patch.hideOn.filter((entry): entry is "phone" | "tablet" | "desktop" => entry === "phone" || entry === "tablet" || entry === "desktop"),
      );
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
  const componentId =
    typeof spec.component === "string" && COMPONENT_IDS.has(spec.component) && (rawType === undefined || !NODE_TYPES.includes(String(rawType) as NodeType))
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
    if (type === "icon" && spec.icon === undefined) node.icon = DEFAULT_ICON;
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

const OBSTACLES: Record<ComponentObstacle, string> = {
  "is-screen": "A screen cannot be a component - pick a layer inside it",
  "in-copy": "This layer is part of a copy already",
  "is-component": "This layer is a component already",
};

/** Turns an existing layer (or a spec inside a parent) into a reusable component master. */
export function createComponent(doc: DesignDoc, args: Loose): ComponentResult {
  let node: DesignNode | null;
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
  if (obstacle) throw new Error(OBSTACLES[obstacle]);
  const name = freeComponentName(doc, typeof args.name === "string" && args.name.trim() ? args.name.trim() : node.name);
  node.master = name;
  return { node, name };
}

/** The texts of a design in one language as messages.json or messages.properties. */
export function exportI18n(doc: DesignDoc, format = "json", language = sourceLanguage(doc)): string {
  if (textRows(doc).length === 0) throw new Error("the design has no texts");
  if (language !== sourceLanguage(doc) && !targetLanguages(doc).includes(language)) throw new Error(`the design has no texts in "${language}"`);
  const normalized = format.trim().toLowerCase();
  if (["json", "messages.json", "react", "react-intl", "intl"].includes(normalized)) return messageFile(doc, "react", language);
  if (["properties", "messages.properties", "java", "tabris", "bundle", "resource"].includes(normalized)) return messageFile(doc, "tabris", language);
  throw new Error(`unknown i18n format "${format}" - use json or properties`);
}
