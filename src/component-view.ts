// Actions on reusable components, and the Components list in the Library.

import type { Editor } from "./state.ts";
import type { DesignNode } from "./model.ts";
import { findNode, walkNodes } from "./model.ts";
import { componentObstacle, createInstance, freeComponentName, instanceAround, instancesOf, mastersOf, overridesOf, resetInstance, unlinkInstance } from "./instances.ts";
import { dropPlace, moveInto } from "./structure.ts";
import { createScreenPicture } from "./screen-picture.ts";

/** Makes the selected layer the main version of a new component; returns why not when it cannot be. */
export function createComponent(editor: Editor): string | null {
  const ids = editor.selectedIds();
  if (ids.length !== 1) return ids.length === 0 ? "Select a layer first" : "Group the layers first, then make the group a component";
  const obstacle = componentObstacle(editor.doc, ids[0]);
  if (obstacle) return obstacle;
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

export interface ComponentHooks {
  jump(id: string): void;
  insert(name: string): void;
}

const THUMBNAIL = { w: 220, h: 110 };
const drawn = new WeakMap<HTMLElement, number>();

export function renderComponents(editor: Editor, container: HTMLElement, summary: HTMLElement, hooks: ComponentHooks): void {
  if (drawn.get(container) === editor.docRevision && container.childElementCount > 0) return;
  drawn.set(container, editor.docRevision);
  const masters = [...mastersOf(editor.doc)].sort(([a], [b]) => a.localeCompare(b));
  summary.textContent = masters.length === 1 ? "1 component" : `${masters.length} components`;
  if (masters.length === 0) {
    const note = document.createElement("p");
    note.className = "empty-note";
    note.textContent = "No components yet. Select a layer on the canvas and choose “Create component” from its menu. Copies of it follow every later change.";
    container.replaceChildren(note);
    return;
  }
  container.replaceChildren(
    ...masters.map(([name, master]) => {
      const card = document.createElement("article");
      card.className = "component-card";
      const picture = createScreenPicture();
      picture.draw(editor.doc, master, Math.min(1, THUMBNAIL.w / master.w, THUMBNAIL.h / master.h));
      const frame = document.createElement("div");
      frame.className = "component-picture";
      frame.appendChild(picture.element);
      const title = document.createElement("strong");
      title.textContent = name;
      const count = instancesOf(editor.doc, name).length;
      const uses = document.createElement("small");
      uses.textContent = count === 1 ? "1 copy" : `${count} copies`;
      const actions = document.createElement("div");
      actions.className = "component-actions";
      const button = (label: string, className: string, run: () => void): void => {
        const element = document.createElement("button");
        element.type = "button";
        element.className = className;
        element.textContent = label;
        element.addEventListener("click", run);
        actions.appendChild(element);
      };
      button("Insert copy", "primary-btn", () => hooks.insert(name));
      button("Go to", "ghost-btn", () => hooks.jump(master.id));
      card.append(frame, title, uses, actions);
      return card;
    }),
  );
}
