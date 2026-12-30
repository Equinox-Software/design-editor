// What can be done with the selected layers, from keys, menus and commands.

import { pasteLayers } from "../core/editing/clipboard.ts";
import { computeLayout } from "../core/geometry/layout.ts";
import type { DesignDoc, DesignNode } from "../core/design/model.ts";
import type { Editor } from "../core/editing/state.ts";
import { dropPlace, groupLayers, hideOthers, moveInto, setLayersLocked, showAllLayers, ungroupLayer } from "../core/editing/structure.ts";
import { screenToWorld } from "./canvas.ts";
import { rootsOf } from "./drags/drag.ts";
import type { Point } from "./pointer.ts";
import { m } from "../paraglide/messages.js";
import { cloneNode, findNode, findParent, insertNode, removeNode, siblingsOf } from "../core/design/tree.ts";

/** Zooms keeping the world point under (screenX, screenY) fixed. */
export function zoomAt(editor: Editor, factor: number, screenX: number, screenY: number): void {
  const view = editor.view;
  const worldX = (screenX - view.panX) / view.zoom;
  const worldY = (screenY - view.panY) / view.zoom;
  const zoom = Math.min(4, Math.max(0.05, view.zoom * factor));
  view.zoom = zoom;
  view.panX = screenX - worldX * zoom;
  view.panY = screenY - worldY * zoom;
  editor.emit();
}

/** Shows the design at its real size. */
export function resetZoom(editor: Editor): void {
  editor.view.zoom = 1;
  editor.emit();
}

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

type Change = (node: DesignNode) => void;

const changeSelected = (editor: Editor, doc: DesignDoc, change: Change): void => {
  for (const id of editor.selectedIds()) {
    const node = findNode(doc.root, id);
    if (node && !node.locked) change(node);
  }
};

const movedBy =
  (dx: number, dy: number): Change =>
  (node) => {
    node.x += dx;
    node.y += dy;
  };

const LEAST_SIZE = 4;
/** Larger or smaller, from the top left corner. */
const resizedBy =
  (dw: number, dh: number): Change =>
  (node) => {
    node.w = Math.max(LEAST_SIZE, node.w + dw);
    node.h = Math.max(LEAST_SIZE, node.h + dh);
  };

export interface ArrowKeys {
  /** Moves or resizes the selection. A repeated press belongs to a key that is held down. */
  press(x: number, y: number, resizes: boolean, isRepeated: boolean): void;
  /** Ends what a held key did, as one step of the history. */
  release(): void;
}

/** While a key is held down only the canvas follows, as in a drag. */
export function createArrowKeys(editor: Editor): ArrowKeys {
  let isHeld = false;
  return {
    press(x, y, resizes, isRepeated) {
      const ids = editor.selectedIds();
      if (ids.length === 0) return;
      const change = resizes ? resizedBy(x, y) : movedBy(x, y);
      if (!isRepeated) {
        editor.update((doc) => changeSelected(editor, doc, change), undefined, rootsOf(editor, ids));
        return;
      }
      if (!isHeld) editor.beginHistory();
      isHeld = true;
      changeSelected(editor, editor.doc, change);
      editor.touchDoc(rootsOf(editor, ids));
    },
    release() {
      if (!isHeld) return;
      isHeld = false;
      editor.commitHistory();
      editor.touchDoc();
    },
  };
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
  walkLocked(editor.doc.root, ids);
  if (ids.length === 0) return 0;
  let changed = 0;
  editor.update((doc) => {
    changed = setLayersLocked(doc, ids, false);
  }, m.canvas_step_unlocked_all());
  return changed;
}

function walkLocked(nodes: DesignNode[], found: string[]): void {
  for (const node of nodes) {
    if (node.locked) found.push(node.id);
    walkLocked(node.children, found);
  }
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
