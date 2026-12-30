// Keeps copies like their main versions after every edit.

import type { DesignNode, DesignDoc } from "../design/model.ts";
import { walkNodes } from "../design/tree.ts";
import { syncPropertyDefaults } from "./component-properties.ts";
import { linkInstance, unlinkInstance, rebuildInstance, overridesOf } from "./instances.ts";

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

/** The main versions of a design after an edit. */
interface Masters {
  /** The main version by name; those of the design win over those of its libraries. */
  byName: Map<string, DesignNode>;
  /** The new names of renamed components by their old ones. */
  renamed: Map<string, string>;
}

/** Of two layers with one name the known one stays the main version; the other was duplicated from it. */
function settleMasters(doc: DesignDoc, before: ComponentsBefore): Masters {
  const oldNames = new Map([...before.masters].map(([name, node]) => [node.id, name]));
  const renamed = new Map<string, string>();
  const marked: DesignNode[] = [];
  const own = new Map<string, DesignNode>();
  walkNodes(doc.root, (node) => {
    const name = node.master;
    if (!name) return;
    marked.push(node);
    const oldName = oldNames.get(node.id);
    if (oldName !== undefined && oldName !== name) renamed.set(oldName, name);
    if (!own.has(name) || before.masters.get(name)?.id === node.id) own.set(name, node);
  });
  for (const [name, node] of own) {
    const old = before.masters.get(name);
    if (old && JSON.stringify(old) !== JSON.stringify(node)) syncPropertyDefaults(old, node);
  }
  for (const node of marked) {
    const master = own.get(node.master!)!;
    if (master !== node) linkInstance(master, node);
  }
  const byName = new Map((doc.library?.masters ?? []).flatMap((master) => (master.master ? [[master.master, master] as const] : [])));
  for (const [name, node] of own) byName.set(name, node);
  return { byName, renamed };
}

export interface FollowResult {
  /** Copies whose layers were moved, added or removed, which only the main version decides. */
  restored: number;
}

/** Brings all copies in line with their main versions after an edit. */
export function followMasters(doc: DesignDoc, before: ComponentsBefore): FollowResult {
  const { byName, renamed } = settleMasters(doc, before);
  const result: FollowResult = { restored: 0 };
  const done = new Set<string>();
  /** The components being brought in line right now, which must not contain themselves. */
  const open = new Set<string>();
  const changed = new Map<string, boolean>();

  const follow = (instance: DesignNode): void => {
    const known = instance.instance!;
    const name = byName.has(known) ? known : (renamed.get(known) ?? known);
    const master = byName.get(name);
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
