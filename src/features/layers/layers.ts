// The tree of layers.

import { m } from "../../paraglide/messages.js";
import type { ListedLayer } from "../../core/editing/layer-drop.ts";
import type { DesignNode } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import { el } from "../../ui/dom.ts";
import { glyph, glyphButton } from "../../ui/glyphs.ts";
import { layerShape } from "../../ui/layer-shape.ts";
import { selectionKey, stale } from "../../ui/stale.ts";
import { findNode, walkNodes } from "../../core/design/tree.ts";
import { linksOf } from "../../core/flow/links.ts";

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
const rowHeight = (): number => (globalThis.matchMedia?.("(pointer: coarse)").matches ? 40 : 27);
const LAYER_WINDOW_THRESHOLD = 120;
const LAYER_OVERSCAN = 8;
const LAYER_DEFAULT_HEIGHT = 600;

const layerScrollBound = new WeakSet<HTMLElement>();

interface LayerDescriptor {
  node: DesignNode;
  depth: number;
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
  const row = el(
    "div",
    "layer-row select-none flex items-center gap-1.25 h-6.75 py-0 px-1.25 rounded-lg text-base whitespace-nowrap hover:bg-base-200 [&.selected]:bg-primary-soft [&.selected]:shadow-[inset_2px_0_0_var(--accent)] [-webkit-tap-highlight-color:transparent] touch-manipulation [-webkit-touch-callout:none] pointer-coarse:h-10 relative [&.dragged]:opacity-45 data-[drop=inside]:bg-primary-soft data-[drop=inside]:shadow-[inset_0_0_0_1.5px_var(--accent)] data-[drop=above]:before:absolute data-[drop=above]:before:left-[var(--drop-indent,5px)] data-[drop=above]:before:right-1 data-[drop=above]:before:-top-px data-[drop=above]:before:h-0.5 data-[drop=above]:before:rounded-[1px] data-[drop=above]:before:bg-primary data-[drop=below]:before:absolute data-[drop=below]:before:left-[var(--drop-indent,5px)] data-[drop=below]:before:right-1 data-[drop=below]:before:h-0.5 data-[drop=below]:before:rounded-[1px] data-[drop=below]:before:bg-primary data-[drop=below]:before:top-auto data-[drop=below]:before:-bottom-px control-motion",
  );
  row.style.paddingLeft = `${5 + depth * 13}px`;
  row.dataset.id = node.id;
  row.id = `layer-${node.id}`;
  row.setAttribute("role", "treeitem");
  row.setAttribute("aria-level", String(depth + 1));
  row.setAttribute("aria-label", node.link ? `${node.name} → ${linkLabel(node)}` : node.name);
  row.setAttribute("aria-selected", "false");
  if (node.children.length > 0) row.setAttribute("aria-expanded", String(!collapsed.has(node.id)));
  if (!node.visible) row.classList.add("hidden-node");
  if (node.locked) row.classList.add("locked-node");

  const caret = el(
    "button",
    "layer-caret size-3 bg-transparent p-0 grid place-items-center text-muted flex-none [&_.glyph]:size-3 aria-[expanded=false]:[&_.glyph]:-rotate-90 [&.empty]:invisible",
  );
  caret.type = "button";
  caret.setAttribute("aria-label", collapsed.has(node.id) ? m.layers_expand() : m.layers_collapse());
  caret.append(glyph("chevron"));
  if (node.children.length === 0) caret.classList.add("empty");
  row.appendChild(caret);

  const icon = el("span", "size-3.25 flex-none grid place-items-center text-muted");
  icon.appendChild(layerShape(node.type));
  row.appendChild(icon);

  const name = el("span", "layer-name flex-1 overflow-hidden text-ellipsis [.layer-row.locked-node_&]:italic [.layer-row.hidden-node_&]:opacity-45");
  name.textContent = node.name;
  row.appendChild(name);

  if (node.master || node.instance) {
    const badge = el("span", "flex-none text-primary text-xs");
    badge.textContent = node.master ? "◆" : "◇";
    badge.title = node.master ? m.layers_main_version({ name: node.master }) : m.layers_copy_of({ name: node.instance! });
    row.appendChild(badge);
  }
  if (node.link) {
    const link = el("span", "flex-initial min-w-0 font-mono text-xs text-primary bg-primary-soft rounded-sm py-0 px-1 truncate");
    link.textContent = `→ ${linkLabel(node)}`;
    link.title = m.layers_links_to({ target: linkLabel(node) });
    row.appendChild(link);
  }
  row.appendChild(
    glyphButton(
      "layer-lock [.layer-row:hover_&]:opacity-80 [.layer-row.locked-node_&]:opacity-80 flex-none size-6 -ml-1.25 bg-transparent p-0.5 text-muted opacity-0 rounded-sm grid place-items-center [&_.glyph]:size-3 [&_.glyph]:fill-none [&_.glyph]:stroke-current [&_.glyph]:stroke-[1.4] [&_.glyph]:[stroke-linecap:round] [&_.glyph]:[stroke-linejoin:round] [.layer-row.locked-node_&]:text-primary",
      node.locked ? "unlock" : "lock",
      node.locked ? m.layers_unlock() : m.layers_lock(),
      node.locked ? m.layers_unlock() : m.layers_lock(),
      () => {},
    ),
  );
  const eyeLabel = node.visible ? m.layers_hide() : m.layers_show();
  row.appendChild(
    glyphButton(
      "layer-eye flex-none size-6 -ml-1.25 bg-transparent p-0.5 text-muted opacity-0 rounded-sm grid place-items-center [.layer-row:hover_&]:opacity-80 [.layer-row.hidden-node_&]:opacity-80 [&_.glyph]:size-3 [&_.glyph]:fill-none [&_.glyph]:stroke-current [&_.glyph]:stroke-[1.4] [&_.glyph]:[stroke-linecap:round] [&_.glyph]:[stroke-linejoin:round] pointer-coarse:opacity-80",
      node.visible ? "eye" : "eye-off",
      eyeLabel,
      eyeLabel,
      () => {},
    ),
  );
  // The list is one stop of the Tab key; the arrow keys lead through it.
  for (const button of row.querySelectorAll("button")) button.tabIndex = -1;
  return row;
}

function renameLayer(editor: Editor, id: string, name: HTMLElement): void {
  const before = findNode(editor.doc.root, id)?.name ?? "";
  const input = document.createElement("input");
  input.value = before;
  input.className = "layer-rename w-full py-px px-0.75 rounded-sm bg-base-100 [font:inherit]";
  name.replaceChildren(input);
  input.focus();
  input.select();
  input.addEventListener("blur", () => {
    input.remove();
    const value = input.value.trim() || before;
    name.textContent = value;
    if (value === before) return;
    editor.update((doc) => {
      const target = findNode(doc.root, id);
      if (target) target.name = value;
    });
  });
  const list = name.closest<HTMLElement>("[role='tree']");
  input.addEventListener("keydown", (event) => {
    if (event.key === "Escape") input.value = before;
    if (event.key === "Enter" || event.key === "Escape") {
      input.blur();
      list?.focus({ preventScroll: true });
    }
    event.stopPropagation();
  });
}

const toggleCollapsed = (editor: Editor, id: string): void => {
  if (!collapsed.delete(id)) collapsed.add(id);
  collapseRevision += 1;
  editor.emit();
};

/** Selects a row and scrolls to it, also where the rows are not drawn. */
function selectRow(editor: Editor, container: HTMLElement, index: number, isAdded = false): void {
  const list = layerDescriptorCache.get(container)?.list ?? [];
  const id = list[Math.min(list.length - 1, Math.max(0, index))]?.node.id;
  if (id === undefined) return;
  if (!layerRows.get(container)?.has(id)) {
    container.scrollTop = index * rowHeight() - container.clientHeight / 2;
    renderLayers(editor, container);
  }
  editor.select(isAdded ? [...new Set([...editor.selectedIds(), id])] : [id]);
}

/** The keys of a tree: up and down, in and out, and F2 to rename. */
function attachLayerKeys(editor: Editor, container: HTMLElement): void {
  container.addEventListener("keydown", (event) => {
    // After a click on a row the arrow keys move the layer on the canvas.
    if (event.target !== container || !container.matches(":focus-visible") || event.ctrlKey || event.metaKey || event.altKey) return;
    const list = layerDescriptorCache.get(container)?.list ?? [];
    const index = list.findIndex(({ node }) => node.id === editor.selectedIds().at(-1));
    const current = list[index];
    const hasChildren = (current?.node.children.length ?? 0) > 0;
    const isClosed = current !== undefined && collapsed.has(current.node.id);
    const go: Record<string, () => void> = {
      ArrowDown: () => selectRow(editor, container, index + 1, event.shiftKey),
      ArrowUp: () => selectRow(editor, container, index === -1 ? list.length - 1 : index - 1, event.shiftKey),
      Home: () => selectRow(editor, container, 0),
      End: () => selectRow(editor, container, list.length - 1),
      ArrowRight: () => {
        if (hasChildren && isClosed) toggleCollapsed(editor, current.node.id);
        else if (hasChildren) selectRow(editor, container, index + 1);
      },
      ArrowLeft: () => {
        if (hasChildren && !isClosed) toggleCollapsed(editor, current.node.id);
        else if (current)
          selectRow(
            editor,
            container,
            list.findLastIndex(({ depth }, at) => at < index && depth < current.depth),
          );
      },
      F2: () => {
        const name = current && layerRows.get(container)?.get(current.node.id)?.element.querySelector<HTMLElement>(".layer-name");
        if (name) renameLayer(editor, current.node.id, name);
      },
    };
    if (!Object.hasOwn(go, event.key)) return;
    event.preventDefault();
    go[event.key]();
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
      toggleCollapsed(editor, id);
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
      }, m.layers_changed_lock());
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
      descriptors.push({ node, depth });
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
  const start = Math.max(0, Math.floor(scrollTop / rowHeight()) - LAYER_OVERSCAN);
  const end = Math.min(total, Math.ceil((scrollTop + height) / rowHeight()) + LAYER_OVERSCAN);
  return { start, end, key: `${start}:${end}` };
}

export function renderLayers(editor: Editor, container: HTMLElement): void {
  if (!layerRows.has(container)) {
    layerRows.set(container, new Map());
    attachLayerEvents(editor, container);
    attachLayerKeys(editor, container);
    container.tabIndex = 0;
    container.setAttribute("role", "tree");
    container.setAttribute("aria-label", m.layers());
    container.setAttribute("aria-multiselectable", "true");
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
      const empty = el("div", "empty-note pt-0.5 pb-1.5 px-1.5 text-muted text-sm leading-[1.5]");
      empty.textContent = filter ? m.layers_no_match() : m.layers_empty();
      wanted.push(empty);
    } else {
      if (window.start > 0) {
        const spacer = el("div", "layer-spacer flex-none pointer-events-none");
        spacer.style.height = `${window.start * rowHeight()}px`;
        spacer.setAttribute("aria-hidden", "true");
        wanted.push(spacer);
      }
      for (let index = window.start; index < window.end; index += 1) {
        const { node, depth } = descriptors[index];
        const signature = layerSignature(node, depth);
        let row = rows.get(node.id);
        if (row?.signature !== signature) {
          row = { element: layerRow(node, depth), signature };
          rows.set(node.id, row);
        }
        used.add(node.id);
        wanted.push(row.element);
      }
      if (window.end < descriptors.length) {
        const spacer = el("div", "layer-spacer flex-none pointer-events-none");
        spacer.style.height = `${(descriptors.length - window.end) * rowHeight()}px`;
        spacer.setAttribute("aria-hidden", "true");
        wanted.push(spacer);
      }
    }
    for (const id of rows.keys()) if (!used.has(id)) rows.delete(id);
    syncChildren(container, wanted);
  }

  const selectionChanged = stale(container, selectionKey(editor));
  if (!rebuilt && !selectionChanged) return;
  for (const selected of container.querySelectorAll(".layer-row.selected")) markRow(selected, false);
  for (const id of editor.selection) {
    const row = rows.get(id)?.element;
    if (row) markRow(row, true);
  }
  const [only] = editor.selectedIds();
  if (rows.has(only)) container.setAttribute("aria-activedescendant", `layer-${only}`);
  else container.removeAttribute("aria-activedescendant");
  if (selectionChanged && editor.selection.size === 1) rows.get(only)?.element.scrollIntoView?.({ block: "nearest" });
}

function markRow(row: Element, isSelected: boolean): void {
  row.classList.toggle("selected", isSelected);
  row.setAttribute("aria-selected", String(isSelected));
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
