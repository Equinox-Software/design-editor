// Reusable components: a layer marked as `master` is the main version, layers
// marked as `instance` are its copies. A copy keeps its place, its own size and
// what was changed on its parts (texts, colors, links); everything else follows
// the main version. Pure data, no DOM.
//
// Every part of a copy names the layer of the main version it stands for
// (`part`), so a change is recognized as the copy's own by comparing both.

import type { DesignDoc, DesignNode } from "../design/model.ts";
import { nextId } from "../design/model.ts";
import { resizeNode } from "../geometry/viewport.ts";
import { walkNodes } from "../design/tree.ts";
import { applyComponentProperties, partKeys, propertyField, setProperty } from "./component-properties.ts";
import { isSame } from "../../shared/json.ts";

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
const OWN = [
  "id",
  "name",
  "x",
  "y",
  "visible",
  "locked",
  "link",
  "screen",
  "resize",
  "hideOn",
  "instance",
  "part",
  "props",
  "task",
  "tracks",
  "unknown",
] as const;
const OWN_SET: ReadonlySet<string> = new Set(OWN);
/** Those of them a component property can still set. */
const SETTABLE_OWN: ReadonlySet<string> = new Set(OWN.filter((key) => !["id", "instance", "part", "props", "unknown"].includes(key)));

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

function partsOf(instance: DesignNode): Map<string, DesignNode> {
  const parts = new Map<string, DesignNode>();
  walkNodes(instance.children, (node) => {
    if (node.part && !parts.has(node.part)) parts.set(node.part, node);
  });
  return parts;
}

function difference(from: DesignNode, to: DesignNode, isRoot: boolean): Override {
  const changes: Record<string, unknown> = {};
  for (const key of OVERRIDABLE) if (!(isRoot && OWN_SET.has(key)) && !isSame(from[key], to[key])) changes[key] = to[key];
  return changes;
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
    for (const key of ["task", "tracks", "unknown"] as const) {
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
    const value = instance.props?.[property.name];
    if (!property.part && value !== undefined && SETTABLE_OWN.has(propertyField(property))) setProperty(instance, property, value);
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
    delete node.unknown;
  });
  delete copy.properties;
  delete copy.props;
  const { master: name, part: _part, screen: _screen, unknown: _unknown, ...rest } = copy;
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
