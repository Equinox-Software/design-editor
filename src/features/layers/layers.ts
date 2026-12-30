// The tree of layers. Of a long list only the rows around the scroll position are drawn, and rows are kept until they change.

import { walkNodes } from "../../core/design/tree.ts";
import type { ListedLayer } from "../../core/editing/layer-drop.ts";
import type { Editor } from "../../core/editing/state.ts";
import { m } from "../../paraglide/messages.js";
import { el } from "../../ui/dom.ts";
import { selectionKey, stale } from "../../ui/stale.ts";
import { attachLayerEvents } from "./layer-events.ts";
import { layerRow, markRow, rowHeight, rowSignature } from "./layer-row.ts";
import { filterChanged, treeKey, treeLayers, type TreeLayer } from "./layer-tree.ts";

/** Longer lists only draw the rows somebody sees. */
const LONG_LIST = 120;
/** Rows drawn above and below of what is seen. */
const OVERSCAN = 8;
const USUAL_HEIGHT = 600;

interface Panel {
  filter: string;
  layers: TreeLayer[];
  /** What `layers` was read for. */
  layersKey: string;
  rows: Map<string, { element: HTMLElement; signature: string }>;
  /** What the rows were drawn for. */
  rowsKey: string;
}

interface Range {
  start: number;
  end: number;
}

const PANELS = new WeakMap<HTMLElement, Panel>();

function createPanel(editor: Editor, container: HTMLElement): Panel {
  const panel: Panel = { filter: "", layers: [], layersKey: "", rows: new Map(), rowsKey: "" };
  attachLayerEvents(editor, {
    container,
    layers: () => panel.layers,
    rowOf: (id) => panel.rows.get(id)?.element,
    reveal(index) {
      container.scrollTop = index * rowHeight() - container.clientHeight / 2;
      renderLayers(editor, container);
    },
  });
  container.tabIndex = 0;
  container.setAttribute("role", "tree");
  container.setAttribute("aria-label", m.layers());
  container.setAttribute("aria-multiselectable", "true");
  container.addEventListener("scroll", () => {
    if (container.querySelector(".layer-spacer")) renderLayers(editor, container);
  });
  PANELS.set(container, panel);
  return panel;
}

/** The rows of the layers panel as they are listed now. */
export function listedLayers(editor: Editor, container: HTMLElement): ListedLayer[] {
  const depths = new Map<string, number>();
  walkNodes(editor.doc.root, (node, _parent, depth) => depths.set(node.id, depth));
  const ids = [...container.querySelectorAll<HTMLElement>(".layer-row")].map((row) => row.dataset.id!);
  return ids
    .filter((id) => depths.has(id))
    .map((id, index, all) => ({ id, depth: depths.get(id)!, isOpen: index + 1 < all.length && depths.get(all[index + 1])! > depths.get(id)! }));
}

export function setLayerFilter(editor: Editor, container: HTMLElement, filter: string): void {
  const panel = PANELS.get(container) ?? createPanel(editor, container);
  panel.filter = filter.trim().toLowerCase();
  filterChanged();
  renderLayers(editor, container);
}

function visibleHeight({ clientHeight }: HTMLElement): number {
  if (clientHeight > 0) return clientHeight;
  return typeof window !== "undefined" && window.innerHeight > 0 ? Math.min(USUAL_HEIGHT, window.innerHeight) : USUAL_HEIGHT;
}

/** The part of the list that is drawn. */
function drawnRange(container: HTMLElement, total: number): Range {
  if (total <= LONG_LIST) return { start: 0, end: total };
  const top = Math.max(0, container.scrollTop || 0);
  return {
    start: Math.max(0, Math.floor(top / rowHeight()) - OVERSCAN),
    end: Math.min(total, Math.ceil((top + visibleHeight(container)) / rowHeight()) + OVERSCAN),
  };
}

/** Takes the place of rows that are not drawn. */
function spacer(count: number): HTMLElement[] {
  if (count === 0) return [];
  const element = el("div", "layer-spacer flex-none pointer-events-none");
  element.style.height = `${count * rowHeight()}px`;
  element.setAttribute("aria-hidden", "true");
  return [element];
}

function drawRows(container: HTMLElement, { rows, layers, filter }: Panel, { start, end }: Range): void {
  const drawn = layers.slice(start, end);
  const elements = drawn.map((layer) => {
    const signature = rowSignature(layer);
    const known = rows.get(layer.node.id);
    if (known?.signature === signature) return known.element;
    const element = layerRow(layer);
    rows.set(layer.node.id, { element, signature });
    return element;
  });
  const used = new Set(drawn.map(({ node }) => node.id));
  for (const id of rows.keys()) if (!used.has(id)) rows.delete(id);
  if (layers.length === 0)
    elements.push(el("div", "empty-note pt-0.5 pb-1.5 px-1.5 text-muted text-sm leading-[1.5]", filter ? m.layers_no_match() : m.layers_empty()));
  syncChildren(container, [...spacer(start), ...elements, ...spacer(layers.length - end)]);
}

function markSelection(editor: Editor, container: HTMLElement, { rows }: Panel): void {
  for (const row of container.querySelectorAll(".layer-row.selected")) markRow(row, false);
  for (const id of editor.selection) {
    const row = rows.get(id)?.element;
    if (row) markRow(row, true);
  }
  const [first] = editor.selectedIds();
  if (rows.has(first)) container.setAttribute("aria-activedescendant", `layer-${first}`);
  else container.removeAttribute("aria-activedescendant");
}

export function renderLayers(editor: Editor, container: HTMLElement): void {
  const panel = PANELS.get(container) ?? createPanel(editor, container);
  const layersKey = treeKey(editor);
  if (panel.layersKey !== layersKey) Object.assign(panel, { layersKey, layers: treeLayers(editor.doc.root, panel.filter) });

  const range = drawnRange(container, panel.layers.length);
  const rowsKey = `${layersKey}:${range.start}:${range.end}`;
  const isRedrawn = panel.rowsKey !== rowsKey;
  panel.rowsKey = rowsKey;
  if (isRedrawn) drawRows(container, panel, range);

  const isSelectionNew = stale(container, selectionKey(editor));
  if (isRedrawn || isSelectionNew) markSelection(editor, container, panel);
  if (!isSelectionNew || editor.selection.size !== 1) return;
  panel.rows.get(editor.selectedIds()[0])?.element.scrollIntoView?.({ block: "nearest" });
}

/** Makes `wanted` the children of a container, touching only what differs. */
function syncChildren(container: HTMLElement, wanted: HTMLElement[]): void {
  const keep = new Set<Element>(wanted);
  for (const child of [...container.children]) if (!keep.has(child)) child.remove();
  let current = container.firstElementChild;
  for (const element of wanted) {
    if (element === current) current = current.nextElementSibling;
    else container.insertBefore(element, current);
  }
}
