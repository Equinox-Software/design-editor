// What can be done with the selected layers, from keys, menus and commands.

import { pasteLayers } from "../../core/editing/clipboard.ts";
import { computeLayout } from "../../core/geometry/layout.ts";
import { cloneNode, findNode, findParent, insertNode, removeNode, siblingsOf, walkNodes } from "../../core/design/tree.ts";
import type { DesignNode } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import { dropPlace, groupLayers, hideOthers, moveInto, setLayersLocked, showAllLayers, ungroupLayer } from "../../core/editing/structure.ts";
import { type Point, screenToWorld } from "../coordinates.ts";
import { m } from "../../paraglide/messages.js";

/** Adds a new layer to the frame under a point, or to the canvas. */
export function placeLayer(editor: Editor, node: DesignNode, at: Point): void {
  editor.update((doc) => {
    doc.root.push(node);
    moveInto(doc, [node.id], dropPlace(doc, editor.layout(), [node.id], at.x, at.y));
  });
  editor.tool = "select";
  editor.select([node.id]);
}

export function deleteSelection(editor: Editor): void {
  const ids = editor.selectedIds().filter((id) => !findNode(editor.doc.root, id)?.locked);
  if (ids.length === 0) return;
  editor.update((doc) => {
    for (const id of ids) removeNode(doc, id);
  });
  editor.selection.clear();
  editor.emit();
}

export function duplicateSelection(editor: Editor): void {
  const ids = editor.selectedIds();
  if (ids.length === 0) return;
  const clones: string[] = [];
  editor.update((doc) => {
    for (const id of ids) {
      const node = findNode(doc.root, id);
      if (!node) continue;
      const parent = findParent(doc.root, id);
      const siblings = parent ? parent.children : doc.root;
      const index = siblings.findIndex((sibling) => sibling.id === id);
      const copy = cloneNode(node);
      copy.x += 16;
      copy.y += 16;
      insertNode(doc, copy, parent?.id ?? null, index + 1);
      clones.push(copy.id);
    }
  });
  editor.select(clones);
}

export function groupSelection(editor: Editor): boolean {
  let group: string | null = null;
  editor.update((doc) => {
    group = groupLayers(doc, editor.selectedIds());
  });
  if (group) editor.select([group]);
  return group !== null;
}

export function ungroupSelection(editor: Editor): void {
  const freed: string[] = [];
  editor.update((doc) => {
    for (const id of editor.selectedIds()) freed.push(...ungroupLayer(doc, id));
  });
  if (freed.length > 0) editor.select(freed);
}

/** Pastes copied layers or text at a point, or where the user is looking; false when there was nothing usable. */
export function pasteIntoEditor(editor: Editor, viewport: HTMLElement, text: string, at?: Point): boolean {
  let pasted: string[] = [];
  const center = at ?? screenToWorld(editor.view, viewport.clientWidth / 2, viewport.clientHeight / 2);
  editor.update((doc) => {
    pasted = pasteLayers(doc, text, { selection: at ? [] : editor.selectedIds(), center });
    if (at) moveInto(doc, pasted, dropPlace(doc, computeLayout(doc), pasted, at.x, at.y));
  });
  if (pasted.length > 0) editor.select(pasted);
  return pasted.length > 0;
}

export function reorder(editor: Editor, direction: 1 | -1): void {
  const ids = editor.selectedIds();
  if (ids.length !== 1) return;
  editor.update((doc) => {
    const id = ids[0];
    const siblings = siblingsOf(doc, id);
    const index = siblings.findIndex((node) => node.id === id);
    const next = index + direction;
    if (index < 0 || next < 0 || next >= siblings.length) return;
    const [node] = siblings.splice(index, 1);
    siblings.splice(next, 0, node);
  });
}

const selectedNodes = (editor: Editor): DesignNode[] => editor.selectedIds().flatMap((id) => findNode(editor.doc.root, id) ?? []);

/** Hides the selected layers, or shows them when all of them are hidden. */
export function toggleSelectionVisible(editor: Editor): void {
  const nodes = selectedNodes(editor);
  if (nodes.length === 0) return;
  const isShown = nodes.some((node) => node.visible);
  editor.update((doc) => {
    for (const { id } of nodes) findNode(doc.root, id)!.visible = !isShown;
  });
}

/** Locks the selected layers, or unlocks them when all of them are locked. */
export function toggleSelectionLocked(editor: Editor): void {
  const nodes = selectedNodes(editor);
  if (nodes.length > 0) setSelectionLocked(editor, !nodes.every((node) => node.locked));
}

export function setSelectionLocked(editor: Editor, locked: boolean): number {
  let changed = 0;
  editor.update(
    (doc) => {
      changed = setLayersLocked(doc, editor.selectedIds(), locked);
    },
    locked ? m.canvas_step_locked() : m.canvas_step_unlocked(),
  );
  return changed;
}

export function unlockAllLayers(editor: Editor): number {
  const ids: string[] = [];
  walkNodes(editor.doc.root, (node) => {
    if (node.locked) ids.push(node.id);
  });
  if (ids.length === 0) return 0;
  let changed = 0;
  editor.update((doc) => {
    changed = setLayersLocked(doc, ids, false);
  }, m.canvas_step_unlocked_all());
  return changed;
}

export function hideOtherSelection(editor: Editor): number {
  let changed = 0;
  editor.update((doc) => {
    changed = hideOthers(doc, editor.selectedIds());
  }, m.canvas_step_hid_others());
  return changed;
}

export function showAllLayersAction(editor: Editor): number {
  let changed = 0;
  editor.update((doc) => {
    changed = showAllLayers(doc);
  }, m.canvas_step_showed_all());
  return changed;
}
