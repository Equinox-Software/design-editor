// Reusable components: a layer marked as `master` is the main version, layers
// marked as `instance` are its copies. A copy keeps its place, its own size and
// what was changed on its parts (texts, colors, links); everything else follows
// the main version. Pure data, no DOM.
//
// Every part of a copy names the layer of the main version it stands for
// (`part`), so a change is recognized as the copy's own by comparing both.

import type { DesignDoc, DesignNode } from "./model.ts";
import { nextId, walkNodes } from "./model.ts";
import { resizeNode } from "./viewport.ts";

/** What a copy may set differently on any of its layers. */
export const OVERRIDABLE = ["text", "fill", "textColor", "visible", "icon", "image", "link", "border", "radius", "opacity", "fontSize", "fontWeight", "align"] as const;
export type Override = Partial<Pick<DesignNode, (typeof OVERRIDABLE)[number]>>;

/** Properties of the copy itself, never taken from the main version. */
const OWN = ["id", "name", "x", "y", "visible", "link", "screen", "resize", "hideOn", "instance", "part"] as const;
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
  return changes as Override;
}

/** What a copy sets differently, by the id of the main version's layer. */
export function overridesOf(master: DesignNode, instance: DesignNode): Map<string, Override> {
  const overrides = new Map<string, Override>();
  const add = (from: DesignNode, to: DesignNode, isRoot: boolean): void => {
    const changes = difference(from, to, isRoot);
    if (Object.keys(changes).length > 0) overrides.set(from.id, changes);
  };
  add(master, instance, true);
  const parts = partsOf(instance);
  walkNodes(master.children, (node) => {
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
  const fresh = structuredClone(master);
  // Texts are set before the size, so a longer one can make the copy grow.
  walkNodes(fresh.children, (node) => assign(node, overrides.get(node.id)));
  const sized = size.w === fresh.w && size.h === fresh.h ? fresh : resizeNode(fresh, size.w, size.h, null);
  walkNodes(sized.children, (node) => {
    node.part = node.id;
    node.id = parts.get(node.id)?.id ?? nextId();
    delete node.master;
    delete node.instance;
  });
  const target = instance as unknown as Record<string, unknown>;
  for (const key of Object.keys(target)) if (!OWN_SET.has(key)) delete target[key];
  for (const [key, value] of Object.entries(sized)) if (!OWN_SET.has(key) && key !== "master") target[key] = value;
  assign(instance, overrides.get(master.id));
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
  let found = false;
  walkNodes(doc.root, (node) => {
    if (node.master || node.instance) found = true;
  });
  return found;
}

// ------------------------------------------------------------ actions

export function freeComponentName(doc: DesignDoc, wanted: string): string {
  const taken = mastersOf(doc);
  const base = wanted.trim() || "Component";
  let name = base;
  for (let count = 2; taken.has(name); count += 1) name = `${base} ${count}`;
  return name;
}

/** Why a layer cannot become a component, or null when it can. */
export function componentObstacle(doc: DesignDoc, id: string): string | null {
  if (doc.root.some((node) => node.id === id && node.type === "frame")) return "A screen cannot be a component - pick a layer inside it";
  if (instanceAround(doc, id)) return "This layer is part of a copy already";
  let isMaster = false;
  walkNodes(doc.root, (node) => {
    if (node.id === id && node.master) isMaster = true;
  });
  return isMaster ? "This layer is a component already" : null;
}

export function createInstance(master: DesignNode, at: { x: number; y: number }): DesignNode {
  const copy = structuredClone(master);
  walkNodes(copy.children, (node) => {
    node.part = node.id;
    node.id = nextId();
    delete node.master;
    delete node.instance;
  });
  const { master: name, part: _part, screen: _screen, ...rest } = copy;
  return { ...rest, ...at, id: nextId(), instance: name };
}

/** Undoes a copy's own changes, including its size. */
export function resetInstance(doc: DesignDoc, instance: DesignNode): void {
  const master = mastersOf(doc).get(instance.instance ?? "");
  if (master) rebuildInstance(master, instance, new Map(), master);
}
