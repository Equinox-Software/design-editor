// The tree of layers.

import { linksOf } from "../../core/flow.ts";
import { m } from "../../paraglide/messages.js";
import type { ListedLayer } from "../../core/layer-drop.ts";
import { type DesignNode, findNode, walkNodes } from "../../core/model.ts";
import type { Editor } from "../../core/state.ts";
import { el } from "../../ui/dom.ts";
import { glyph, glyphButton } from "../../ui/glyphs.ts";
import { selectionKey, stale } from "../../ui/stale.ts";

const collapsed = new Set<string>();
/** Bumped when a layer is collapsed or expanded. */
let collapseRevision = 0;

// ---------------------------------------------------------------- layers

interface LayerRow {
  element: HTMLElement;
  signature: string;
}

const layerRows = new WeakMap<HTMLElement, Map<string, LayerRow>>();
const layerFilters = new WeakMap<HTMLElement, string>();
const layerDescriptorCache = new WeakMap<HTMLElement, { key: string; list: LayerDescriptor[] }>();

/** Windowed layer rows: fixed row height in CSS, rendered around the scroll position. */
const LAYER_ROW_HEIGHT = 27;
const LAYER_WINDOW_THRESHOLD = 120;
const LAYER_OVERSCAN = 8;
const LAYER_DEFAULT_HEIGHT = 600;

const layerScrollBound = new WeakSet<HTMLElement>();

interface LayerDescriptor {
  node: DesignNode;
  depth: number;
  signature: string;
}

function linkLabel(node: DesignNode): string {
  const [first, ...others] = linksOf(node);
  return first ? `${first.screen}${first.state ? ` · ${first.state}` : ""}${others.length > 0 ? ` +${others.length}` : ""}` : "";
}

function layerSignature(node: DesignNode, depth: number): string {
  return [
    node.name,
    node.type,
    node.visible,
    node.locked,
    depth,
    node.children.length > 0,
    collapsed.has(node.id),
    linkLabel(node),
    node.master,
    node.instance,
  ].join("|");
}

function layerRow(node: DesignNode, depth: number): HTMLElement {
  const row = el("div", "layer-row");
  row.style.paddingLeft = `${5 + depth * 13}px`;
  row.dataset.id = node.id;
  if (!node.visible) row.classList.add("hidden-node");
  if (node.locked) row.classList.add("locked-node");

  const caret = el("button", "layer-caret");
  caret.type = "button";
  caret.setAttribute("aria-label", collapsed.has(node.id) ? m.layers_expand() : m.layers_collapse());
  caret.setAttribute("aria-expanded", String(!collapsed.has(node.id)));
  caret.append(glyph("chevron"));
  if (node.children.length === 0) caret.classList.add("empty");
  row.appendChild(caret);

  const icon = el("span", "layer-icon");
  const shape = el("span", `shape shape-${node.type}`);
  if (node.type === "text") shape.textContent = "T";
  if (node.type === "icon") shape.textContent = "✦";
  if (node.type === "image") shape.textContent = "▧";
  icon.appendChild(shape);
  row.appendChild(icon);

  const name = el("span", "layer-name");
  name.textContent = node.name;
  row.appendChild(name);

  if (node.master || node.instance) {
    const badge = el("span", "layer-component");
    badge.textContent = node.master ? "◆" : "◇";
    badge.title = node.master ? `Main version of ${node.master}` : `Copy of ${node.instance}`;
    row.appendChild(badge);
  }
  if (node.link) {
    const link = el("span", "layer-link");
    link.textContent = `→ ${linkLabel(node)}`;
    link.title = `Links to ${linkLabel(node)}`;
    row.appendChild(link);
  }
  row.appendChild(
    glyphButton(
      "layer-lock",
      node.locked ? "unlock" : "lock",
      node.locked ? "Unlock layer" : "Lock layer",
      node.locked ? "Unlock layer" : "Lock layer",
      () => {},
    ),
  );
  const eyeLabel = node.visible ? "Hide layer" : "Show layer";
  row.appendChild(glyphButton("layer-eye", node.visible ? "eye" : "eye-off", eyeLabel, eyeLabel, () => {}));
  return row;
}

function renameLayer(editor: Editor, id: string, name: HTMLElement): void {
  const before = findNode(editor.doc.root, id)?.name ?? "";
  const input = document.createElement("input");
  input.value = before;
  input.className = "layer-rename";
  name.replaceChildren(input);
  input.focus();
  input.select();
  input.addEventListener("blur", () => {
    const value = input.value.trim() || before;
    name.textContent = value;
    if (value === before) return;
    editor.update((doc) => {
      const target = findNode(doc.root, id);
      if (target) target.name = value;
    });
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") input.blur();
    if (event.key === "Escape") {
      input.value = before;
      input.blur();
    }
    event.stopPropagation();
  });
}

/** One set of listeners serves every row, however often rows come and go. */
function attachLayerEvents(editor: Editor, container: HTMLElement): void {
  const rowIdOf = (event: Event): string | undefined => (event.target as HTMLElement).closest<HTMLElement>(".layer-row")?.dataset.id;
  container.addEventListener("click", (event) => {
    const id = rowIdOf(event);
    const target = event.target as HTMLElement;
    if (!id || target.closest(".layer-rename")) return;
    if (target.closest(".layer-caret")) {
      if (!collapsed.delete(id)) collapsed.add(id);
      collapseRevision += 1;
      editor.emit();
    } else if (target.closest(".layer-eye")) {
      editor.update((doc) => {
        const node = findNode(doc.root, id);
        if (node) node.visible = !node.visible;
      });
    } else if (target.closest(".layer-lock")) {
      editor.update((doc) => {
        const node = findNode(doc.root, id);
        if (!node) return;
        if (node.locked) delete node.locked;
        else node.locked = true;
      }, "Changed lock");
    } else if ((event as MouseEvent).shiftKey) {
      editor.toggleSelect(id);
    } else {
      editor.select([id]);
    }
  });
  container.addEventListener("dblclick", (event) => {
    const name = (event.target as HTMLElement).closest<HTMLElement>(".layer-name");
    const id = rowIdOf(event);
    if (name && id && !name.querySelector("input")) renameLayer(editor, id, name);
  });
}

/** Layers whose name or an ancestor's or descendant's name contains the filter. */
function filterLayers(nodes: DesignNode[], filter: string): Set<string> {
  const shown = new Set<string>();
  const visit = (node: DesignNode, inside: boolean): boolean => {
    const matches = inside || node.name.toLowerCase().includes(filter);
    const below = node.children.map((child) => visit(child, matches)).some(Boolean);
    if (matches || below) shown.add(node.id);
    return matches || below;
  };
  for (const node of nodes) visit(node, false);
  return shown;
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

export function expandLayer(editor: Editor, id: string): void {
  if (!collapsed.delete(id)) return;
  collapseRevision += 1;
  editor.emit();
}

export function setLayerFilter(editor: Editor, container: HTMLElement, filter: string): void {
  layerFilters.set(container, filter.trim().toLowerCase());
  collapseRevision += 1;
  renderLayers(editor, container);
}

function layerDescriptors(editor: Editor, filter: string): LayerDescriptor[] {
  const shown = filter ? filterLayers(editor.doc.root, filter) : null;
  const descriptors: LayerDescriptor[] = [];
  const visit = (nodes: DesignNode[], depth: number): void => {
    // Topmost layers first, like every design tool.
    for (const node of nodes.toReversed()) {
      if (shown && !shown.has(node.id)) continue;
      descriptors.push({ node, depth, signature: layerSignature(node, depth) });
      if (shown || !collapsed.has(node.id)) visit(node.children, depth + 1);
    }
  };
  visit(editor.doc.root, 0);
  return descriptors;
}

function layerWindow(container: HTMLElement, total: number): { start: number; end: number; key: string } {
  if (total <= LAYER_WINDOW_THRESHOLD) return { start: 0, end: total, key: "all" };
  const height =
    container.clientHeight > 0
      ? container.clientHeight
      : typeof window !== "undefined" && window.innerHeight > 0
        ? Math.min(LAYER_DEFAULT_HEIGHT, window.innerHeight)
        : LAYER_DEFAULT_HEIGHT;
  const scrollTop = Math.max(0, container.scrollTop || 0);
  const start = Math.max(0, Math.floor(scrollTop / LAYER_ROW_HEIGHT) - LAYER_OVERSCAN);
  const end = Math.min(total, Math.ceil((scrollTop + height) / LAYER_ROW_HEIGHT) + LAYER_OVERSCAN);
  return { start, end, key: `${start}:${end}` };
}

export function renderLayers(editor: Editor, container: HTMLElement): void {
  if (!layerRows.has(container)) {
    layerRows.set(container, new Map());
    attachLayerEvents(editor, container);
  }
  if (!layerScrollBound.has(container)) {
    layerScrollBound.add(container);
    container.addEventListener("scroll", () => {
      if (container.querySelector(".layer-spacer")) renderLayers(editor, container);
    });
  }
  const rows = layerRows.get(container)!;
  const filter = layerFilters.get(container) ?? "";
  const docKey = `${editor.docRevision}:${collapseRevision}`;
  let cachedDescriptors = layerDescriptorCache.get(container);
  if (!cachedDescriptors || cachedDescriptors.key !== docKey) {
    cachedDescriptors = { key: docKey, list: layerDescriptors(editor, filter) };
    layerDescriptorCache.set(container, cachedDescriptors);
  }
  const descriptors = cachedDescriptors.list;
  const window = layerWindow(container, descriptors.length);
  const rebuilt = staleLayers(editor, container, `${docKey}:${window.key}`);
  if (rebuilt) {
    const wanted: HTMLElement[] = [];
    const used = new Set<string>();
    if (descriptors.length === 0) {
      const empty = el("div", "empty-note");
      empty.textContent = filter ? m.layers_no_match() : m.layers_empty();
      wanted.push(empty);
    } else {
      if (window.start > 0) {
        const spacer = el("div", "layer-spacer");
        spacer.style.height = `${window.start * LAYER_ROW_HEIGHT}px`;
        spacer.setAttribute("aria-hidden", "true");
        wanted.push(spacer);
      }
      for (let index = window.start; index < window.end; index += 1) {
        const { node, depth, signature } = descriptors[index];
        let row = rows.get(node.id);
        if (row?.signature !== signature) {
          row = { element: layerRow(node, depth), signature };
          rows.set(node.id, row);
        }
        used.add(node.id);
        wanted.push(row.element);
      }
      if (window.end < descriptors.length) {
        const spacer = el("div", "layer-spacer");
        spacer.style.height = `${(descriptors.length - window.end) * LAYER_ROW_HEIGHT}px`;
        spacer.setAttribute("aria-hidden", "true");
        wanted.push(spacer);
      }
    }
    for (const id of rows.keys()) if (!used.has(id)) rows.delete(id);
    syncChildren(container, wanted);
  }

  const selectionChanged = stale(container, selectionKey(editor));
  if (!rebuilt && !selectionChanged) return;
  for (const selected of container.querySelectorAll(".layer-row.selected")) selected.classList.remove("selected");
  for (const id of editor.selection) rows.get(id)?.element.classList.add("selected");
  const [only] = editor.selectedIds();
  if (selectionChanged && editor.selection.size === 1) rows.get(only)?.element.scrollIntoView?.({ block: "nearest" });
}

const layerKeys = new WeakMap<HTMLElement, string>();

function staleLayers(editor: Editor, container: HTMLElement, key: string): boolean {
  if (layerKeys.get(container) === key) return false;
  layerKeys.set(container, key);
  return true;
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
