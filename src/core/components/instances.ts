// Reusable components: a layer marked as `master` is the main version, layers
// marked as `instance` are its copies. A copy keeps its place, its own size and
// what was changed on its parts (texts, colors, links); everything else follows
// the main version. Pure data, no DOM.
//
// Every part of a copy names the layer of the main version it stands for
// (`part`), so a change is recognized as the copy's own by comparing both.

import { type ComponentProperty, type DesignDoc, type DesignNode, nextId } from "../design/model.ts";
import { resizeNode } from "../geometry/viewport.ts";
import { walkNodes } from "../design/tree.ts";

/** What a copy may set differently on any of its layers. */
export const OVERRIDABLE = [
  "text",
  "textKey",
  "fill",
  "textColor",
  "visible",
  "icon",
  "image",
  "link",
  "border",
  "radius",
  "opacity",
  "fontSize",
  "fontWeight",
  "align",
  "fontFamily",
  "lineHeight",
  "letterSpacing",
  "runs",
  "imageFit",
  "imageFocus",
  "imageCrop",
  "sizing",
  "minW",
  "maxW",
  "minH",
  "maxH",
  "clip",
] as const;
export type Override = Partial<Pick<DesignNode, (typeof OVERRIDABLE)[number]>>;

/** Properties of the copy itself, never taken from the main version. */
const OWN = ["id", "name", "x", "y", "visible", "locked", "link", "screen", "resize", "hideOn", "instance", "part", "props", "task", "tracks"] as const;
const OWN_SET: ReadonlySet<string> = new Set(OWN);

const same = (a: unknown, b: unknown): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);

export function mastersOf(doc: DesignDoc): Map<string, DesignNode> {
  const masters = new Map<string, DesignNode>();
  for (const master of doc.library?.masters ?? []) if (master.master) masters.set(master.master, master);
  const local = new Map<string, DesignNode>();
  walkNodes(doc.root, (node) => {
    if (node.master && !local.has(node.master)) local.set(node.master, node);
  });
  for (const [name, node] of local) masters.set(name, node);
  return masters;
}

export function instancesOf(doc: DesignDoc, name: string): DesignNode[] {
  const found: DesignNode[] = [];
  walkNodes(doc.root, (node) => {
    if (node.instance === name) found.push(node);
  });
  return found;
}

/** The copy a layer belongs to: the layer itself or an ancestor. */
export function instanceAround(doc: DesignDoc, id: string): DesignNode | null {
  const visit = (nodes: DesignNode[], around: DesignNode | null): DesignNode | null | undefined => {
    for (const node of nodes) {
      const instance = around ?? (node.instance ? node : null);
      if (node.id === id) return instance;
      const below = visit(node.children, instance);
      if (below !== undefined) return below;
    }
    return undefined;
  };
  return visit(doc.root, null) ?? null;
}

/** Readable, unique names for the layers inside a component, e.g. "Row > Label#2". */
export function partKeys(master: DesignNode): Map<string, DesignNode> {
  const keys = new Map<string, DesignNode>();
  const visit = (node: DesignNode, prefix: string): void => {
    for (const child of node.children) {
      const base = prefix ? `${prefix} > ${child.name}` : child.name;
      let key = base;
      for (let count = 2; keys.has(key); count += 1) key = `${base}#${count}`;
      keys.set(key, child);
      visit(child, key);
    }
  };
  visit(master, "");
  return keys;
}

function partsOf(instance: DesignNode): Map<string, DesignNode> {
  const parts = new Map<string, DesignNode>();
  walkNodes(instance.children, (node) => {
    if (node.part && !parts.has(node.part)) parts.set(node.part, node);
  });
  return parts;
}

function difference(from: DesignNode, to: DesignNode, isRoot: boolean): Override {
  const changes: Record<string, unknown> = {};
  for (const key of OVERRIDABLE) if (!(isRoot && OWN_SET.has(key)) && !same(from[key], to[key])) changes[key] = to[key];
  return changes;
}

function propertyField(property: ComponentProperty): string {
  if (property.field) return property.field;
  if (property.type === "text") return "text";
  if (property.type === "image") return "image";
  if (property.type === "color") return "fill";
  if (property.type === "boolean") return "visible";
  return "fontSize";
}

const SIZE_PRESETS: Record<string, number> = {
  xs: 10,
  small: 12,
  sm: 12,
  medium: 16,
  md: 16,
  large: 24,
  lg: 24,
  xl: 32,
};

function propertyValue(property: ComponentProperty, value: string | number | boolean): unknown {
  if (property.type === "boolean") {
    if (property.values) {
      const mapped = property.values[value === true ? "true" : "false"] ?? property.values[String(value)];
      if (mapped !== undefined) return mapped;
    }
    if (typeof value === "boolean") return value;
    return value !== "false" && value !== "" && value !== 0;
  }
  if (property.type === "size") {
    if (property.values?.[String(value)] !== undefined) return property.values[String(value)];
    if (typeof value === "number") return value;
    if (typeof value === "string" && /^-?\d+(?:\.\d+)?$/.test(value)) return Number(value);
    if (typeof value === "string") {
      const preset = SIZE_PRESETS[value.toLowerCase()];
      if (preset !== undefined) return preset;
    }
    return value;
  }
  return typeof value === "string" ? value : String(value);
}

/** Keeps a property default in step when the layer it targets is edited on the main version. */
function syncPropertyDefaults(beforeMaster: DesignNode, master: DesignNode): void {
  const properties = master.properties;
  if (!properties || properties.length === 0) return;
  const oldKeys = partKeys(beforeMaster);
  const newKeys = partKeys(master);
  for (const property of properties) {
    if (property.default === undefined) continue;
    const oldTarget = !property.part || property.part === "" ? beforeMaster : oldKeys.get(property.part);
    const newTarget = !property.part || property.part === "" ? master : newKeys.get(property.part);
    if (!oldTarget || !newTarget) continue;
    const field = propertyField(property);
    const key = field === "width" ? "w" : field === "height" ? "h" : field;
    const oldValue = (oldTarget as unknown as Record<string, unknown>)[key];
    const newValue = (newTarget as unknown as Record<string, unknown>)[key];
    if (oldValue === undefined || newValue === undefined || same(oldValue, newValue)) continue;
    const resolved = propertyValue(property, property.default);
    const matches = same(oldValue, resolved) || (typeof oldValue === "number" && typeof resolved === "number" && Math.abs(oldValue - resolved) < 1e-6);
    if (matches && (typeof newValue === "string" || typeof newValue === "number" || typeof newValue === "boolean")) property.default = newValue;
  }
}

function assignProperty(node: DesignNode, field: string, raw: unknown): void {
  const target = node as unknown as Record<string, unknown>;
  const key = field === "width" ? "w" : field === "height" ? "h" : field;
  const numeric = new Set(["w", "h", "x", "y", "fontSize", "fontWeight", "lineHeight", "letterSpacing", "opacity", "radius", "minW", "maxW", "minH", "maxH"]);
  let value: unknown = raw;
  if (numeric.has(key) && typeof raw === "string" && /^-?\d+(?:\.\d+)?$/.test(raw)) value = Number(raw);
  if (key === "visible") value = Boolean(raw);
  if (typeof value === "number" && !Number.isFinite(value)) return;
  if (key === "w" || key === "h") value = Math.max(1, Number(value));
  if (key === "fontSize" && typeof value === "number") value = Math.max(1, value);
  if (key === "lineHeight" && typeof value === "number") value = Math.max(0.5, value);
  if (key === "opacity" && typeof value === "number") value = Math.max(0, Math.min(1, value));
  if (value === undefined) return;
  target[key] = value;
}

/**
 * A master with its declared property defaults and a copy's property values
 * applied, without touching explicit per-layer overrides.
 */
export function applyComponentProperties(master: DesignNode, props?: Record<string, string | number | boolean | undefined>): DesignNode {
  const copy = structuredClone(master);
  const properties = master.properties;
  if (!properties || properties.length === 0) return copy;
  const keys = partKeys(copy);
  for (const property of properties) {
    const value = props?.[property.name] !== undefined ? props[property.name] : property.default;
    if (value === undefined) continue;
    const target = !property.part || property.part === "" ? copy : keys.get(property.part);
    if (!target) continue;
    assignProperty(target, propertyField(property), propertyValue(property, value));
  }
  return copy;
}

/** What a copy sets differently, by the id of the main version's layer. */
export function overridesOf(master: DesignNode, instance: DesignNode): Map<string, Override> {
  const overrides = new Map<string, Override>();
  const baseline = applyComponentProperties(master, instance.props);
  const add = (from: DesignNode, to: DesignNode, isRoot: boolean): void => {
    const changes = difference(from, to, isRoot);
    if (Object.keys(changes).length > 0) overrides.set(from.id, changes);
  };
  add(baseline, instance, true);
  const parts = partsOf(instance);
  walkNodes(baseline.children, (node) => {
    const part = parts.get(node.id);
    if (part) add(node, part, false);
  });
  return overrides;
}

function assign(node: DesignNode, changes: Override | undefined): void {
  if (!changes) return;
  for (const [key, value] of Object.entries(changes)) {
    if (value === undefined) delete (node as unknown as Record<string, unknown>)[key];
    else Object.assign(node, { [key]: structuredClone(value) });
  }
}

/** Makes a copy look like the main version again, except for its overrides and its size. */
export function rebuildInstance(master: DesignNode, instance: DesignNode, overrides: Map<string, Override>, size: { w: number; h: number }): void {
  const parts = partsOf(instance);
  const fresh = applyComponentProperties(master, instance.props);
  // Texts are set before the size, so a longer one can make the copy grow.
  walkNodes(fresh.children, (node) => assign(node, overrides.get(node.id)));
  const sized = size.w === fresh.w && size.h === fresh.h ? fresh : resizeNode(fresh, size.w, size.h, null);
  walkNodes(sized.children, (node) => {
    const known = parts.get(node.id);
    node.part = node.id;
    node.id = known?.id ?? nextId();
    for (const key of ["task", "tracks"] as const) {
      if (known?.[key]) Object.assign(node, { [key]: known[key] });
      else delete node[key];
    }
    delete node.master;
    delete node.instance;
  });
  const target = instance as unknown as Record<string, unknown>;
  for (const key of Object.keys(target)) if (!OWN_SET.has(key)) delete target[key];
  for (const [key, value] of Object.entries(sized)) {
    if (OWN_SET.has(key) || key === "master" || key === "properties" || key === "props") continue;
    target[key] = value;
  }
  assign(instance, overrides.get(master.id));
  // Root visibility is the copy's own, unless a property on the root sets it.
  for (const property of master.properties ?? []) {
    if (property.part && property.part !== "") continue;
    if (instance.props?.[property.name] === undefined) continue;
    const field = propertyField(property);
    const key = field === "width" ? "w" : field === "height" ? "h" : field;
    if (OWN_SET.has(key) && key !== "props" && key !== "properties" && key !== "id" && key !== "instance" && key !== "part") {
      assignProperty(instance, field, propertyValue(property, instance.props[property.name]));
    }
  }
}

/** Turns a layer that looks like the main version into a copy of it. */
export function linkInstance(master: DesignNode, node: DesignNode): void {
  const keys = new Map([...partKeys(master)].map(([key, part]) => [key, part.id]));
  delete node.master;
  node.instance = master.master!;
  for (const [key, child] of partKeys(node)) {
    const part = keys.get(key);
    if (part) child.part = part;
    else delete child.part;
    delete child.master;
    delete child.instance;
  }
}

/** The layers a copy no longer needs to be linked by. */
export function unlinkInstance(node: DesignNode): void {
  delete node.instance;
  walkNodes(node.children, (child) => {
    delete child.part;
  });
}

/** Components as they were before an edit, to tell what the edit changed. */
export interface ComponentsBefore {
  /** Main versions by component name. */
  masters: Map<string, DesignNode>;
  /** The copies as JSON, by id. */
  copies: Map<string, string>;
}

export function snapshotComponents(doc: DesignDoc): ComponentsBefore {
  const before: ComponentsBefore = { masters: new Map(), copies: new Map() };
  const visit = (nodes: DesignNode[]): void => {
    for (const node of nodes) {
      if (node.master && !before.masters.has(node.master)) before.masters.set(node.master, structuredClone(node));
      if (node.instance) before.copies.set(node.id, JSON.stringify(node));
      else visit(node.children);
    }
  };
  visit(doc.root);
  return before;
}

const geometryOf = (node: DesignNode): string => {
  const boxes: string[] = [];
  walkNodes(node.children, (child) => boxes.push(`${child.part ?? "?"}:${child.x},${child.y},${child.w},${child.h}`));
  return boxes.join("|");
};

export interface FollowResult {
  /** Copies whose layers were moved, added or removed, which only the main version decides. */
  restored: number;
}

/** Brings all copies in line with their main versions after an edit. */
export function followMasters(doc: DesignDoc, before: ComponentsBefore): FollowResult {
  const all: DesignNode[] = [];
  walkNodes(doc.root, (node) => {
    if (node.master) all.push(node);
  });
  const renamed = new Map<string, string>();
  const ids = new Map([...before.masters].map(([name, node]) => [node.id, name]));
  // Of two layers with one name the known one stays the main version; the other was duplicated from it.
  const masters = new Map<string, DesignNode>();
  for (const master of doc.library?.masters ?? []) if (master.master) masters.set(master.master, master);
  const localMasters = new Map<string, DesignNode>();
  for (const node of all) {
    const name = node.master!;
    const oldName = ids.get(node.id);
    if (oldName !== undefined && oldName !== name) renamed.set(oldName, name);
    if (!localMasters.has(name) || before.masters.get(name)?.id === node.id) localMasters.set(name, node);
  }
  for (const [name, node] of localMasters) masters.set(name, node);
  for (const [name, node] of localMasters) {
    const beforeMaster = before.masters.get(name);
    if (beforeMaster && JSON.stringify(beforeMaster) !== JSON.stringify(node)) syncPropertyDefaults(beforeMaster, node);
  }
  for (const node of all) {
    const master = localMasters.get(node.master!)!;
    if (master !== node) linkInstance(master, node);
  }

  const result: FollowResult = { restored: 0 };
  const done = new Set<string>();
  const open = new Set<string>();
  const changed = new Map<string, boolean>();

  const follow = (instance: DesignNode): void => {
    const known = instance.instance!;
    const name = masters.has(known) ? known : (renamed.get(known) ?? known);
    const master = masters.get(name);
    if (!master || open.has(name)) {
      unlinkInstance(instance);
      return;
    }
    settle(name, master);
    const old = before.masters.get(known) ?? master;
    if (!changed.has(name)) changed.set(name, JSON.stringify(old) !== JSON.stringify(master));
    // A pasted copy brings its layers along, but not what they stand for.
    if (instance.children.length > 0 && !instance.children.some((child) => child.part)) linkInstance(old, instance);
    instance.instance = name;
    const drawn = before.copies.get(instance.id);
    const isTouched = drawn !== JSON.stringify(instance);
    if (!isTouched && !changed.get(name)) return;
    if (isTouched && drawn && geometryOf(JSON.parse(drawn) as DesignNode) !== geometryOf(instance)) result.restored += 1;
    const size = { w: instance.w === old.w ? master.w : instance.w, h: instance.h === old.h ? master.h : instance.h };
    rebuildInstance(master, instance, overridesOf(old, instance), size);
  };

  const followIn = (nodes: DesignNode[]): void => {
    for (const node of nodes) {
      if (node.instance) {
        follow(node);
        continue;
      }
      delete node.part;
      if (node.master) settle(node.master, node);
      else followIn(node.children);
    }
  };

  /** Copies inside a main version come first, since its own copies contain them. */
  function settle(name: string, master: DesignNode): void {
    if (done.has(name)) return;
    done.add(name);
    open.add(name);
    followIn(master.children);
    open.delete(name);
  }

  followIn(doc.root);
  return result;
}

export function hasComponents(doc: DesignDoc): boolean {
  const visit = (nodes: DesignNode[]): boolean => {
    for (const node of nodes) {
      if (node.master || node.instance) return true;
      if (visit(node.children)) return true;
    }
    return false;
  };
  return visit(doc.root);
}

// ------------------------------------------------------------ actions

export function freeComponentName(doc: DesignDoc, wanted: string): string {
  const taken = mastersOf(doc);
  const base = wanted.trim() || "Component";
  let name = base;
  for (let count = 2; taken.has(name); count += 1) name = `${base} ${count}`;
  return name;
}

export type ComponentObstacle = "is-screen" | "in-copy" | "is-component";

/** Why a layer cannot become a component, or null when it can. */
export function componentObstacle(doc: DesignDoc, id: string): ComponentObstacle | null {
  if (doc.root.some((node) => node.id === id && node.type === "frame")) return "is-screen";
  if (instanceAround(doc, id)) return "in-copy";
  let isMaster = false;
  walkNodes(doc.root, (node) => {
    if (node.id === id && node.master) isMaster = true;
  });
  return isMaster ? "is-component" : null;
}

export function createInstance(master: DesignNode, at: { x: number; y: number }): DesignNode {
  const copy = applyComponentProperties(master, undefined);
  walkNodes(copy.children, (node) => {
    node.part = node.id;
    node.id = nextId();
    delete node.master;
    delete node.instance;
  });
  delete copy.properties;
  delete copy.props;
  const { master: name, part: _part, screen: _screen, ...rest } = copy;
  return { ...rest, ...at, id: nextId(), instance: name };
}

/** Changes property values on a copy while keeping its explicit layer overrides. */
export function setInstanceProps(master: DesignNode, instance: DesignNode, values: Record<string, string | number | boolean>): void {
  const overrides = overridesOf(master, instance);
  if (Object.keys(values).length === 0) delete instance.props;
  else instance.props = { ...values };
  rebuildInstance(master, instance, overrides, { w: instance.w, h: instance.h });
}

/** Undoes a copy's own changes, including its size. */
export function resetInstance(doc: DesignDoc, instance: DesignNode): void {
  const master = mastersOf(doc).get(instance.instance ?? "");
  if (master) rebuildInstance(master, instance, new Map(), master);
}
