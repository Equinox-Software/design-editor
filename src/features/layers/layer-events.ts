// What clicks and keys do in the list of layers. One set of listeners serves every row, however often rows come and go.

import type { DesignNode } from "../../core/design/model.ts";
import { findNode } from "../../core/design/tree.ts";
import type { Editor } from "../../core/editing/state.ts";
import { m } from "../../paraglide/messages.js";
import { isCollapsed, toggleCollapsed, type TreeLayer } from "./layer-tree.ts";
import { renameLayer } from "./rename-layer.ts";

export interface LayerList {
  container: HTMLElement;
  /** All listed layers, also those whose rows are not drawn. */
  layers(): TreeLayer[];
  /** The row of a layer, while it is drawn. */
  rowOf(id: string): HTMLElement | undefined;
  /** Scrolls to a place in the list and draws the rows there. */
  reveal(index: number): void;
}

const ROW_ACTIONS: ReadonlyArray<[selector: string, run: (editor: Editor, id: string) => void]> = [
  [".layer-caret", toggleCollapsed],
  [".layer-eye", (editor, id) => changeLayer(editor, id, (node) => (node.visible = !node.visible))],
  [".layer-lock", toggleLock],
];

function changeLayer(editor: Editor, id: string, change: (node: DesignNode) => void, label?: string): void {
  editor.update((doc) => {
    const node = findNode(doc.root, id);
    if (node) change(node);
  }, label);
}

function toggleLock(editor: Editor, id: string): void {
  changeLayer(
    editor,
    id,
    (node) => {
      if (node.locked) delete node.locked;
      else node.locked = true;
    },
    m.layers_changed_lock(),
  );
}

/** Selects a row and scrolls to it, also where the rows are not drawn. */
function selectRow(editor: Editor, list: LayerList, index: number, isAdded = false): void {
  const layers = list.layers();
  const id = layers[Math.min(layers.length - 1, Math.max(0, index))]?.node.id;
  if (id === undefined) return;
  if (!list.rowOf(id)) list.reveal(index);
  editor.select(isAdded ? [...new Set([...editor.selectedIds(), id])] : [id]);
}

/** The keys of a tree: up and down, in and out, and F2 to rename. */
function onKey(editor: Editor, list: LayerList, event: KeyboardEvent): void {
  const layers = list.layers();
  const index = layers.findIndex(({ node }) => node.id === editor.selectedIds().at(-1));
  const current: TreeLayer | undefined = layers[index];
  const hasChildren = (current?.node.children.length ?? 0) > 0;
  const isClosed = current !== undefined && isCollapsed(current.node.id);
  const go = (to: number, isAdded = false): void => selectRow(editor, list, to, isAdded);
  const keys: Record<string, () => void> = {
    ArrowDown: () => go(index + 1, event.shiftKey),
    ArrowUp: () => go(index === -1 ? layers.length - 1 : index - 1, event.shiftKey),
    Home: () => go(0),
    End: () => go(layers.length - 1),
    ArrowRight: () => {
      if (hasChildren && isClosed) toggleCollapsed(editor, current.node.id);
      else if (hasChildren) go(index + 1);
    },
    ArrowLeft: () => {
      if (hasChildren && !isClosed) toggleCollapsed(editor, current.node.id);
      else if (current) go(layers.findLastIndex(({ depth }, at) => at < index && depth < current.depth));
    },
    F2: () => {
      const name = current && list.rowOf(current.node.id)?.querySelector<HTMLElement>(".layer-name");
      if (name) renameLayer(editor, current.node.id, name);
    },
  };
  if (!Object.hasOwn(keys, event.key)) return;
  event.preventDefault();
  keys[event.key]();
}

export function attachLayerEvents(editor: Editor, list: LayerList): void {
  const { container } = list;
  const rowIdOf = (event: Event): string | undefined => (event.target as HTMLElement).closest<HTMLElement>(".layer-row")?.dataset.id;

  container.addEventListener("click", (event) => {
    const id = rowIdOf(event);
    const target = event.target as HTMLElement;
    if (!id || target.closest(".layer-rename")) return;
    const action = ROW_ACTIONS.find(([selector]) => target.closest(selector));
    if (action) action[1](editor, id);
    else if (event.shiftKey) editor.toggleSelect(id);
    else editor.select([id]);
  });
  container.addEventListener("dblclick", (event) => {
    const name = (event.target as HTMLElement).closest<HTMLElement>(".layer-name");
    const id = rowIdOf(event);
    if (name && id && !name.querySelector("input")) renameLayer(editor, id, name);
  });
  container.addEventListener("keydown", (event) => {
    // After a click on a row the arrow keys move the layer on the canvas.
    if (event.target !== container || !container.matches(":focus-visible") || event.ctrlKey || event.metaKey || event.altKey) return;
    onKey(editor, list, event);
  });
}
