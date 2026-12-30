// What people do with reusable components: making them, and adding, resetting and detaching copies.

import { createComponentLayer } from "../../core/components/component-layers.ts";
import type { ComponentId } from "../../core/components/components.ts";
import {
  type ComponentObstacle,
  componentObstacle,
  createInstance,
  freeComponentName,
  instanceAround,
  instancesOf,
  mastersOf,
  overridesOf,
  resetInstance,
  unlinkInstance,
} from "../../core/components/instances.ts";
import type { DesignNode } from "../../core/design/model.ts";
import { findNode, walkNodes } from "../../core/design/tree.ts";
import type { Editor } from "../../core/editing/state.ts";
import { dropPlace, moveInto } from "../../core/editing/structure.ts";
import { m } from "../../paraglide/messages.js";

const OBSTACLES: Record<ComponentObstacle, () => string> = {
  "is-screen": m.canvas_component_screen,
  "in-copy": m.canvas_component_copy,
  "is-component": m.canvas_component_master,
};

/** Makes the selected layer the main version of a new component; returns why not when it cannot be. */
export function createComponent(editor: Editor): string | null {
  const ids = editor.selectedIds();
  if (ids.length !== 1) return ids.length === 0 ? m.canvas_select_first() : m.canvas_group_first();
  const obstacle = componentObstacle(editor.doc, ids[0]);
  if (obstacle) return OBSTACLES[obstacle]();
  editor.update((doc) => {
    const node = findNode(doc.root, ids[0])!;
    node.master = freeComponentName(doc, node.name);
  });
  return null;
}

/** Adds a copy of a component around a point of the canvas. */
export function insertCopy(editor: Editor, name: string, at: { x: number; y: number }): string | null {
  const master = mastersOf(editor.doc).get(name);
  if (!master) return null;
  const copy = createInstance(master, { x: Math.round(at.x - master.w / 2), y: Math.round(at.y - master.h / 2) });
  editor.update((doc) => {
    doc.root.push(copy);
    const place = dropPlace(doc, editor.layout(), [copy.id], at.x, at.y);
    const isInside = place.parentId !== null && (instanceAround(doc, place.parentId) !== null || containsMaster(doc.root, name, place.parentId));
    if (!isInside) moveInto(doc, [copy.id], place);
  });
  editor.select([copy.id]);
  return copy.id;
}

/** Adds a ready-made framework component to the canvas around a point. */
export function insertKitComponent(editor: Editor, component: ComponentId, at: { x: number; y: number }): string {
  const node = createComponentLayer(component);
  node.x = Math.round(at.x - node.w / 2);
  node.y = Math.round(at.y - node.h / 2);
  editor.update((doc) => {
    doc.root.push(node);
    const place = dropPlace(doc, editor.layout(), [node.id], at.x, at.y);
    moveInto(doc, [node.id], place);
  });
  editor.select([node.id]);
  return node.id;
}

/** Whether a layer lies inside the main version of a component, which cannot hold a copy of itself. */
function containsMaster(root: DesignNode[], name: string, id: string): boolean {
  let found = false;
  walkNodes(root, (node) => {
    if (node.master === name && findNode([node], id)) found = true;
  });
  return found;
}

export function selectedCopy(editor: Editor): DesignNode | null {
  const ids = editor.selectedIds();
  return ids.length === 1 ? instanceAround(editor.doc, ids[0]) : null;
}

export function detachCopy(editor: Editor, id: string): void {
  editor.update((doc) => {
    const copy = findNode(doc.root, id);
    if (copy) unlinkInstance(copy);
  });
}

export function resetCopy(editor: Editor, id: string): void {
  editor.update((doc) => {
    const copy = findNode(doc.root, id);
    if (copy) resetInstance(doc, copy);
  });
}

/** Takes the mark off a main version; its copies become ordinary layers. */
export function dissolveComponent(editor: Editor, name: string): void {
  editor.update((doc) => {
    for (const copy of instancesOf(doc, name)) unlinkInstance(copy);
    const master = mastersOf(doc).get(name);
    if (master) delete master.master;
  });
}

/** How many layers of a copy differ from the main version. */
export function countOverrides(editor: Editor, copy: DesignNode): number {
  const master = mastersOf(editor.doc).get(copy.instance ?? "");
  return master ? overridesOf(master, copy).size : 0;
}
