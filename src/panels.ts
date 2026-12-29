// Side panels: layers tree, design tokens, inspector and comments list.
// Every function rebuilds its container from the editor state; main.ts skips
// a panel while it contains the focused element so typing never gets lost.

import type { Editor } from "./state.ts";
import { brandMarkSrc } from "./brand.ts";
import type {
  ComponentProperty,
  DesignDoc,
  DesignNode,
  IconRef,
  ImageFit,
  JsonFormsElement,
  ResizeRule,
  SizingMode,
  StackAlign,
  StackJustify,
} from "./model.ts";
import { DEVICES, findNode, findParent, IMAGE_URL, imageOf, RESIZE_X, RESIZE_Y, resolveColor, walkNodes } from "./model.ts";
import { boundsOf, clipsContent, computeLayout, type LayoutEntry } from "./layout.ts";
import { centerInParent } from "./snap.ts";
import { distributeLayers } from "./structure.ts";
import { componentOf, componentLabel, componentsFor, frameworkLabel, supportsComponent, type Framework } from "./components.ts";
import { horizontalRule, verticalRule } from "./viewport.ts";
import type { CheckFinding, CheckKind } from "./checks.ts";
import type { ListedLayer } from "./layer-drop.ts";
import { componentObstacle, mastersOf, partKeys, setInstanceProps } from "./instances.ts";
import { decodeSvgDataUrl, parseSvgLayers } from "./svg-import.ts";
import { embedImage } from "./image-embed.ts";
import { countOverrides, createComponent, detachCopy, dissolveComponent, resetCopy } from "./component-view.ts";
import { deleteSelection, duplicateSelection, groupSelection } from "./interaction.ts";
import { usageReport } from "./overview.ts";
import { addScreen, addScreenState, flowSummary, flowToJson, flowToMermaid, layoutFlow, readFlow } from "./flow.ts";
import { iconLabel, icons, isMuiVariant, MUI_VARIANTS, MUI_VARIANT_LABELS } from "./icons.ts";
import { renderMarkdown } from "./markdown.ts";
import { renderMermaid } from "./mermaid.ts";
import {
  controlInfo,
  createElementNode,
  isLayoutElement,
  type Messages,
  propertyScopes,
  refreshControlNode,
  refreshLabelNode,
  resizeAncestors,
} from "./jsonforms.ts";

const collapsed = new Set<string>();
/** Bumped when a layer is collapsed or expanded. */
let collapseRevision = 0;

// Panels rebuild their DOM, which is expensive on big documents. Each one
// remembers the state it last rendered for and skips identical work.
const panelKeys = new WeakMap<HTMLElement, string>();

const panelOwners = new WeakMap<HTMLElement, Editor>();

function stale(container: HTMLElement, key: string): boolean {
  if (panelKeys.get(container) === key) return false;
  panelKeys.set(container, key);
  return true;
}

function staleFor(container: HTMLElement, editor: Editor, key: string): boolean {
  if (panelKeys.get(container) === key && panelOwners.get(container) === editor) return false;
  panelKeys.set(container, key);
  panelOwners.set(container, editor);
  return true;
}

/** Panel content keys, so a revision change that leaves the view identical skips the DOM rebuild. */
const panelContentKeys = new WeakMap<HTMLElement, string>();
const panelContentOwners = new WeakMap<HTMLElement, Editor>();

function contentCached(container: HTMLElement, editor: Editor, key: string): boolean {
  return panelContentOwners.get(container) === editor && panelContentKeys.get(container) === key;
}

function rememberContent(container: HTMLElement, editor: Editor, key: string): void {
  panelContentOwners.set(container, editor);
  panelContentKeys.set(container, key);
}

let flowCache: { doc: DesignDoc; revision: number; report: ReturnType<typeof readFlow> } | null = null;

function editorFlow(editor: Editor): ReturnType<typeof readFlow> {
  const cache = flowCache;
  if (cache && cache.doc === editor.doc && cache.revision === editor.docRevision) return cache.report;
  const report = readFlow(editor.doc);
  flowCache = { doc: editor.doc, revision: editor.docRevision, report };
  return report;
}

function selectionKey(editor: Editor): string {
  return editor.selectedIds().join(",");
}

function el(tag: string, className?: string): HTMLElement {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

function iconButton(className: string, label: string, glyph: string): HTMLButtonElement {
  const button = el("button", className) as HTMLButtonElement;
  button.type = "button";
  button.setAttribute("aria-label", label);
  button.title = label;
  button.textContent = glyph;
  return button;
}

function hexOr(value: string, fallback: string): string {
  return /^#[0-9a-f]{6}/i.test(value) ? value.slice(0, 7) : fallback;
}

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
  return node.link ? `${node.link.screen}${node.link.state ? ` · ${node.link.state}` : ""}` : "";
}

function layerSignature(node: DesignNode, depth: number): string {
  return [node.name, node.type, node.visible, depth, node.children.length > 0, collapsed.has(node.id), linkLabel(node), node.master, node.instance].join("|");
}

function layerRow(node: DesignNode, depth: number): HTMLElement {
  const row = el("div", "layer-row");
  row.style.paddingLeft = `${5 + depth * 13}px`;
  row.dataset.id = node.id;
  if (!node.visible) row.classList.add("hidden-node");

  const caret = el("button", "layer-caret") as HTMLButtonElement;
  caret.type = "button";
  caret.setAttribute("aria-label", collapsed.has(node.id) ? "Expand" : "Collapse");
  caret.textContent = collapsed.has(node.id) ? "▸" : "▾";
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
  row.appendChild(iconButton("layer-eye", node.visible ? "Hide layer" : "Show layer", node.visible ? "◦" : "●"));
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
      empty.textContent = filter ? "No layer has this name." : "No layers yet. Draw a frame to start.";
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

// ---------------------------------------------------------------- tokens

export function renderTokens(editor: Editor, container: HTMLElement): void {
  const tokenKey = JSON.stringify([editor.doc.tokens, editor.doc.library?.tokens ?? null]);
  if (!staleFor(container, editor, tokenKey)) return;
  container.replaceChildren();
  const names = Object.keys(editor.doc.tokens).sort();
  const shared = Object.entries(editor.doc.library?.tokens ?? {})
    .filter(([name]) => editor.doc.tokens[name] === undefined)
    .sort(([a], [b]) => a.localeCompare(b));
  if (names.length === 0 && shared.length === 0) {
    const empty = el("div", "empty-note");
    empty.textContent = "No tokens. Add colors to reuse them everywhere.";
    container.appendChild(empty);
    return;
  }
  for (const name of names) {
    const row = el("div", "token-row");
    const value = editor.doc.tokens[name];

    const swatch = document.createElement("input");
    swatch.type = "color";
    swatch.className = "token-swatch";
    swatch.value = hexOr(value, "#000000");
    swatch.setAttribute("aria-label", `Color of token ${name}`);
    swatch.addEventListener("input", () => {
      editor.update((doc) => {
        doc.tokens[name] = swatch.value;
      });
    });
    row.appendChild(swatch);

    const nameEl = el("span", "token-name");
    nameEl.textContent = name;
    nameEl.title = "Double-click to rename";
    nameEl.addEventListener("dblclick", () => {
      const input = document.createElement("input");
      input.value = name;
      input.style.cssText = "border:none;background:var(--surface);font:inherit;font-size:12.5px;width:100%;border-radius:4px;padding:1px 3px;";
      nameEl.replaceWith(input);
      input.focus();
      input.select();
      const commit = (): void => {
        const next = input.value.trim().replace(/^@/, "").replace(/\s+/g, "-");
        if (!next || next === name || editor.doc.tokens[next] !== undefined) {
          editor.emit();
          return;
        }
        editor.update((doc) => {
          doc.tokens[next] = doc.tokens[name];
          delete doc.tokens[name];
          walkNodes(doc.root, (node) => {
            const rewrite = (value: string): string => (value === `@${name}` ? `@${next}` : value);
            node.fill = rewrite(node.fill);
            node.textColor = rewrite(node.textColor);
            if (node.border) node.border.color = rewrite(node.border.color);
          });
        });
      };
      input.addEventListener("blur", commit);
      input.addEventListener("keydown", (event) => {
        event.stopPropagation();
        if (event.key === "Enter") input.blur();
        if (event.key === "Escape") editor.emit();
      });
    });
    row.appendChild(nameEl);

    const valueEl = el("span", "token-value");
    valueEl.textContent = value;
    row.appendChild(valueEl);

    const del = iconButton("token-delete", `Delete token ${name}`, "×");
    del.addEventListener("click", () => {
      editor.update((doc) => {
        delete doc.tokens[name];
      });
    });
    row.appendChild(del);
    container.appendChild(row);
  }
  if (shared.length > 0) {
    const head = el("div", "token-shared-head");
    head.textContent = "Shared from library";
    container.appendChild(head);
    for (const [name, value] of shared) {
      const row = el("div", "token-row shared");
      const swatch = el("span", "token-swatch token-shared-swatch");
      swatch.style.background = hexOr(value, "#000000");
      const nameEl = el("span", "token-name");
      nameEl.textContent = name;
      const valueEl = el("span", "token-value");
      valueEl.textContent = value;
      row.append(swatch, nameEl, valueEl);
      container.appendChild(row);
    }
  }
}

// ---------------------------------------------------------------- inspector

const fieldInputs = new WeakMap<HTMLElement, HTMLInputElement>();
const fieldSelects = new WeakMap<HTMLElement, HTMLSelectElement>();

function inputOf(field: HTMLElement): HTMLInputElement | undefined {
  return fieldInputs.get(field);
}

function selectOf(field: HTMLElement): HTMLSelectElement | undefined {
  return fieldSelects.get(field);
}

function numberField(label: string, value: number, onCommit: (value: number) => void, suffix = ""): HTMLElement {
  const wrap = el("label", "field");
  const span = el("span");
  span.textContent = label;
  const input = document.createElement("input");
  input.type = "number";
  input.value = String(Math.round(value * 100) / 100);
  fieldInputs.set(wrap, input);
  input.addEventListener("change", () => {
    const parsed = Number(input.value);
    if (!Number.isNaN(parsed)) onCommit(parsed);
  });
  wrap.append(span, input);
  if (suffix) {
    const unit = el("span");
    unit.textContent = suffix;
    wrap.append(unit);
  }
  return wrap;
}

function optionalNumberField(label: string, value: number | undefined, onCommit: (value: number | undefined) => void): HTMLElement {
  const wrap = el("label", "field");
  const span = el("span");
  span.textContent = label;
  const input = document.createElement("input");
  input.type = "number";
  input.placeholder = "auto";
  input.value = value === undefined ? "" : String(Math.round(value * 100) / 100);
  input.addEventListener("change", () => {
    if (input.value.trim() === "") {
      onCommit(undefined);
      return;
    }
    const parsed = Number(input.value);
    if (!Number.isNaN(parsed)) onCommit(parsed);
  });
  wrap.append(span, input);
  return wrap;
}

function labeledSelect(label: string, options: Array<[string, string]>, value: string, onChange: (value: string) => void): HTMLElement {
  const wrap = selectField(options, value, onChange);
  const span = el("span");
  span.textContent = label;
  wrap.prepend(span);
  selectOf(wrap)?.setAttribute("aria-label", label);
  return wrap;
}

function stepInput(field: HTMLElement, step: string): HTMLElement {
  const input = inputOf(field);
  if (input) input.step = step;
  return field;
}

function ghostButton(label: string, title: string, onClick: () => void): HTMLButtonElement {
  const button = el("button", "ghost-btn") as HTMLButtonElement;
  button.type = "button";
  button.textContent = label;
  button.title = title;
  button.addEventListener("click", onClick);
  return button;
}

function colorField(editor: Editor, rawValue: string, onChange: (value: string) => void): HTMLElement {
  const wrap = el("label", "field");
  const swatch = document.createElement("input");
  swatch.type = "color";
  swatch.value = hexOr(resolveColor(editor.doc, rawValue), "#000000");
  swatch.setAttribute("aria-label", "Color");
  swatch.addEventListener("input", () => onChange(swatch.value));
  const text = document.createElement("input");
  text.type = "text";
  text.value = rawValue;
  text.spellcheck = false;
  text.addEventListener("change", () => onChange(text.value.trim()));
  wrap.append(swatch, text);
  return wrap;
}

const selectTemplates = new Map<string, HTMLSelectElement>();
const SELECT_TEMPLATE_LIMIT = 64;

function selectTemplate(options: Array<[string, string]>): HTMLSelectElement {
  const key = JSON.stringify(options);
  let template = selectTemplates.get(key);
  if (!template) {
    template = document.createElement("select");
    for (const [optionValue, label] of options) {
      const option = document.createElement("option");
      option.value = optionValue;
      option.textContent = label;
      template.appendChild(option);
    }
    if (selectTemplates.size >= SELECT_TEMPLATE_LIMIT) {
      const oldest = selectTemplates.keys().next().value;
      if (oldest !== undefined) selectTemplates.delete(oldest);
    }
    selectTemplates.set(key, template);
  }
  return template;
}

function selectField(options: Array<[string, string]>, value: string, onChange: (value: string) => void): HTMLElement {
  const wrap = el("label", "field");
  const select = selectTemplate(options).cloneNode(true) as HTMLSelectElement;
  select.value = value;
  select.addEventListener("change", () => onChange(select.value));
  fieldSelects.set(wrap, select);
  wrap.appendChild(select);
  return wrap;
}

function section(container: HTMLElement, title?: string): HTMLElement {
  const box = el("div", "insp-section");
  if (title) {
    const head = el("div", "insp-section-title");
    head.textContent = title;
    box.appendChild(head);
  }
  container.appendChild(box);
  return box;
}

function updateSelected(editor: Editor, mutate: (node: DesignNode) => void): void {
  editor.update((doc) => {
    for (const id of editor.selectedIds()) {
      const node = findNode(doc.root, id);
      if (node) mutate(node);
    }
  });
}

/** Aligning a multi-selection: match edges of every node's world rect. */
function align(editor: Editor, mode: "left" | "hcenter" | "right" | "top" | "vcenter" | "bottom"): void {
  const layout = computeLayout(editor.doc);
  const entries = editor
    .selectedIds()
    .map((id) => layout.get(id))
    .filter((entry): entry is LayoutEntry => entry !== undefined);
  const bounds = boundsOf(entries);
  if (!bounds) return;
  editor.update((doc) => {
    for (const id of editor.selectedIds()) {
      const node = findNode(doc.root, id);
      const entry = layout.get(id);
      if (!node || !entry) continue;
      if (mode === "left") node.x += bounds.x - entry.x;
      if (mode === "hcenter") node.x += bounds.x + bounds.w / 2 - (entry.x + entry.w / 2);
      if (mode === "right") node.x += bounds.x + bounds.w - (entry.x + entry.w);
      if (mode === "top") node.y += bounds.y - entry.y;
      if (mode === "vcenter") node.y += bounds.y + bounds.h / 2 - (entry.y + entry.h / 2);
      if (mode === "bottom") node.y += bounds.y + bounds.h - (entry.y + entry.h);
    }
  });
}

// ---------------------------------------------------------------- responsive

/** How the layer behaves at other viewport sizes, and which component it is. */
function renderResponsiveInspector(editor: Editor, container: HTMLElement, node: DesignNode, framework: Framework, parent: DesignNode | null): void {
  const box = section(container, "Responsive");
  if (parent) {
    const setRule = (axis: "x" | "y", value: string): void =>
      updateSelected(editor, (target) => {
        const rule = { ...target.resize } as Record<"x" | "y", string | undefined>;
        if (value) rule[axis] = value;
        else delete rule[axis];
        if (rule.x || rule.y) target.resize = rule as ResizeRule;
        else delete target.resize;
      });
    const auto = parent.stack
      ? { x: "Auto", y: "Auto" }
      : { x: `Auto (${horizontalRule(parent.w, { ...node, resize: undefined })})`, y: `Auto (${verticalRule(parent.h, { ...node, resize: undefined })})` };
    const row = el("div", "insp-row");
    for (const [axis, rules, label] of [
      ["x", RESIZE_X, "Horizontal"],
      ["y", RESIZE_Y, "Vertical"],
    ] as const) {
      const field = selectField(
        [["", auto[axis]], ...rules.map((rule) => [rule, rule[0].toUpperCase() + rule.slice(1)] as [string, string])],
        node.resize?.[axis] ?? "",
        (value) => setRule(axis, value),
      );
      field.title = `${label}: what the layer does when its parent gets another size`;
      selectOf(field)!.setAttribute("aria-label", `${label} resizing`);
      row.appendChild(field);
    }
    box.appendChild(row);

    const hide = el("div", "seg");
    hide.setAttribute("role", "group");
    hide.setAttribute("aria-label", "Show on");
    for (const device of DEVICES) {
      const shown = !node.hideOn?.includes(device);
      const button = el("button", shown ? "active" : "") as HTMLButtonElement;
      button.type = "button";
      button.textContent = device[0].toUpperCase() + device.slice(1);
      button.title = shown ? `Shown on ${device}, click to hide it there` : `Hidden on ${device}`;
      button.setAttribute("aria-pressed", String(shown));
      button.addEventListener("click", () =>
        updateSelected(editor, (target) => {
          const hidden = new Set(target.hideOn);
          if (!hidden.delete(device)) hidden.add(device);
          if (hidden.size > 0) target.hideOn = DEVICES.filter((entry) => hidden.has(entry));
          else delete target.hideOn;
        }),
      );
      hide.appendChild(button);
    }
    box.appendChild(hide);
  }

  const recognized = componentOf(node.component ? { ...node, component: undefined } : node, parent === null);
  const frameworkName = frameworkLabel(framework);
  const autoLabel =
    recognized === null ? "none" : supportsComponent(framework, recognized) ? recognized : `${componentLabel(recognized)} (not in ${frameworkName})`;
  const available = componentsFor(framework).map((spec) => [spec.id, spec.label] as [string, string]);
  const current =
    node.component && node.component !== "none" && !supportsComponent(framework, node.component)
      ? [[node.component, `${componentLabel(node.component)} (not in ${frameworkName})`] as [string, string]]
      : [];
  const component = selectField([["", `Component: auto (${autoLabel})`], ...available, ...current, ["none", "No component"]], node.component ?? "", (value) =>
    updateSelected(editor, (target) => {
      if (value) target.component = value;
      else delete target.component;
    }),
  );
  component.title = `What the layer is drawn as in the ${frameworkName} framework`;
  selectOf(component)!.setAttribute("aria-label", "Component");
  box.appendChild(component);
  if (node.component && node.component !== "none" && !supportsComponent(framework, node.component)) {
    const warning = el("small", "framework-missing");
    warning.textContent = `${frameworkName} does not have a ${componentLabel(node.component).toLowerCase()} - pick a supported component or switch the project framework.`;
    box.appendChild(warning);
  }
}

// ---------------------------------------------------------------- checks

type CheckIconName =
  "contrast" | "text" | "layout" | "targets" | "viewports" | "tokens" | "flow" | "libraries" | "shieldCheck" | "shieldAlert" | "shieldCross" | "arrow";

const CHECK_ICON_PATHS: Record<CheckIconName, string[]> = {
  contrast: ["M8 2.3a5.7 5.7 0 1 0 0 11.4A5.7 5.7 0 0 0 8 2.3z", "M8 2.6v10.8", "M5 8h2.1", "M5.7 6.1h1.4", "M5.7 9.9h1.4"],
  text: ["M3.6 4h8.8", "M8 4v8.4", "M6.2 12.4h3.6"],
  layout: ["M2.5 3.2h7.5v7.5H2.5z", "M6 5.8h7.5v7.5H6z"],
  targets: ["M8 4.4a3.6 3.6 0 1 0 0 7.2 3.6 3.6 0 0 0 0-7.2z", "M8 1.8v1.7", "M8 12.5v1.7", "M1.8 8h1.7", "M12.5 8h1.7"],
  viewports: ["M2.4 3.4h11.2v7H2.4z", "M6 12.6h4", "M8 10.4v2.2"],
  tokens: ["M8 2.2l4.6 5.8L8 13.8 3.4 8z", "M6 8l1.2 1.2L10 6.2"],
  flow: ["M3 5h9.2", "M9.6 2l3 3-3 3", "M13 11H3.8", "M6.4 8l-3 3 3 3"],
  libraries: ["M5 2.8h7.2v9.5H5z", "M3.2 4.6v9h6.8"],
  shieldCheck: ["M8 1.7l4.8 1.9v4.1c0 3.1-2 5.3-4.8 6.6-2.8-1.3-4.8-3.5-4.8-6.6V3.6z", "M5.5 8l1.8 1.8 3.2-3.4"],
  shieldAlert: ["M8 1.7l4.8 1.9v4.1c0 3.1-2 5.3-4.8 6.6-2.8-1.3-4.8-3.5-4.8-6.6V3.6z", "M8 5.1v3.6", "M8 10.8h.1"],
  shieldCross: ["M8 1.7l4.8 1.9v4.1c0 3.1-2 5.3-4.8 6.6-2.8-1.3-4.8-3.5-4.8-6.6V3.6z", "M5.9 5.9l4.2 4.2", "M10.1 5.9l-4.2 4.2"],
  arrow: ["M3.5 8h9", "M9 4.5L12.5 8 9 11.5"],
};

const CHECK_GROUPS: Record<CheckKind, { icon: CheckIconName; description: string }> = {
  Contrast: { icon: "contrast", description: "Text contrast against the color behind it (WCAG 2.2 AA)." },
  Text: { icon: "text", description: "Readable text sizes, and text that fits inside its box." },
  Layout: { icon: "layout", description: "Layers cut off by, or placed outside, their parent frame." },
  Targets: { icon: "targets", description: "Linked layers at least 24 × 24 so they are easy to tap." },
  Viewports: { icon: "viewports", description: "Screens that hold together at phone, tablet and desktop sizes." },
  Tokens: { icon: "tokens", description: "Missing design tokens referenced by fills, text or borders." },
  Flow: { icon: "flow", description: "Links, start screens and navigation between screens." },
  Libraries: { icon: "libraries", description: "Shared design libraries referenced by this document." },
};

function checkIcon(name: CheckIconName, className = "checks-icon"): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg") as SVGSVGElement;
  svg.setAttribute("class", className);
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("aria-hidden", "true");
  for (const d of CHECK_ICON_PATHS[name]) {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d);
    svg.appendChild(path);
  }
  return svg;
}

function renderCheckOverview(status: "ok" | "warnings" | "errors", errors: number, warnings: number, areas: number): HTMLElement {
  const card = el("section", "checks-overview");
  card.dataset.status = status;
  const mark = el("span", "checks-overview-mark");
  mark.appendChild(checkIcon(status === "errors" ? "shieldCross" : status === "warnings" ? "shieldAlert" : "shieldCheck", "checks-icon checks-overview-icon"));
  const body = el("div", "checks-overview-body");
  const eyebrow = el("span", "checks-eyebrow");
  eyebrow.textContent = "Accessibility audit";
  const title = document.createElement("h2");
  title.className = "checks-overview-title";
  title.textContent = status === "errors" ? "Needs attention" : status === "warnings" ? "Worth a look" : "All clear";
  const copy = el("p", "checks-overview-copy");
  if (status === "ok") {
    copy.textContent = "No findings - contrast, text, sizes, links and viewports look fine.";
  } else {
    const parts: string[] = [];
    if (errors > 0) parts.push(`${errors} ${errors === 1 ? "error" : "errors"}`);
    if (warnings > 0) parts.push(`${warnings} ${warnings === 1 ? "warning" : "warnings"}`);
    copy.textContent = `${parts.join(", ")} across ${areas} ${areas === 1 ? "area" : "areas"}. Click a finding to jump to its layer.`;
  }
  const stats = el("div", "checks-stats");
  const addStat = (count: number, one: string, many: string, tone: string): void => {
    const chip = el("span", `checks-stat ${tone}${count === 0 ? " is-zero" : ""}`);
    const value = document.createElement("strong");
    value.textContent = String(count);
    chip.append(value, document.createTextNode(` ${count === 1 ? one : many}`));
    stats.appendChild(chip);
  };
  addStat(errors, "error", "errors", "error");
  addStat(warnings, "warning", "warnings", "warning");
  addStat(areas, "area", "areas", "neutral");
  body.append(eyebrow, title, copy, stats);
  card.append(mark, body);
  return card;
}

function renderCheckedAreas(): HTMLElement {
  const box = el("section", "checks-covered");
  box.setAttribute("aria-labelledby", "checks-covered-title");
  const head = el("header", "checks-covered-head");
  const title = document.createElement("h3");
  title.className = "checks-covered-title";
  title.id = "checks-covered-title";
  title.textContent = "Checked areas";
  const copy = el("span", "checks-covered-copy");
  copy.textContent = "Slate runs these checks on every change.";
  head.append(title, copy);
  const grid = el("div", "checks-covered-grid");
  for (const kind of Object.keys(CHECK_GROUPS) as CheckKind[]) {
    const info = CHECK_GROUPS[kind];
    const item = el("div", "checks-covered-item");
    const icon = el("span", "checks-covered-icon");
    icon.appendChild(checkIcon(info.icon));
    const text = el("span", "checks-covered-text");
    const name = document.createElement("strong");
    name.textContent = kind;
    const description = document.createElement("small");
    description.textContent = info.description;
    text.append(name, description);
    item.append(icon, text);
    grid.appendChild(item);
  }
  box.append(head, grid);
  return box;
}

/** Renders the design checks as an audit overview, grouped by kind; a click jumps to the layer. */
const checkHandlers = new WeakMap<HTMLElement, (id: string) => void>();

export function renderChecks(editor: Editor, container: HTMLElement, summary: HTMLElement, check: () => CheckFinding[], onJump: (id: string) => void): void {
  checkHandlers.set(container, onJump);
  const revisionKey = String(editor.docRevision);
  if (panelKeys.get(container) === revisionKey && panelOwners.get(container) === editor) return;
  const findings = check();
  const contentKey = `checks:${JSON.stringify(findings)}`;
  panelKeys.set(container, revisionKey);
  panelOwners.set(container, editor);
  if (contentCached(container, editor, contentKey)) return;
  rememberContent(container, editor, contentKey);
  container.replaceChildren();
  let errors = 0;
  const kinds = new Map<CheckKind, CheckFinding[]>();
  for (const finding of findings) {
    if (finding.severity === "error") errors += 1;
    const list = kinds.get(finding.kind);
    if (list) list.push(finding);
    else kinds.set(finding.kind, [finding]);
  }
  const warnings = findings.length - errors;
  summary.textContent = `${errors} ${errors === 1 ? "error" : "errors"}, ${warnings} ${warnings === 1 ? "warning" : "warnings"}`;
  const status = errors > 0 ? "errors" : warnings > 0 ? "warnings" : "ok";
  const areas = findings.length === 0 ? Object.keys(CHECK_GROUPS).length : kinds.size;
  const page = el("div", "checks-page");
  page.appendChild(renderCheckOverview(status, errors, warnings, areas));
  if (findings.length === 0) {
    page.appendChild(renderCheckedAreas());
  } else {
    const groups = el("div", "check-groups");
    for (const [kind, group] of kinds) {
      const info = CHECK_GROUPS[kind];
      const box = el("section", "check-group");
      box.dataset.kind = kind;
      const titleId = `check-group-${kind.toLowerCase()}`;
      box.setAttribute("aria-labelledby", titleId);
      const head = el("header", "check-group-head");
      const icon = el("span", "check-group-icon");
      icon.appendChild(checkIcon(info.icon));
      const heading = el("div", "check-group-heading");
      const title = document.createElement("h3");
      title.className = "check-group-title";
      title.id = titleId;
      const name = el("span", "check-group-name");
      name.textContent = kind;
      const count = el("span", "check-group-count");
      count.textContent = String(group.length);
      count.setAttribute("aria-label", `${group.length} ${group.length === 1 ? "finding" : "findings"}`);
      title.append(name, document.createTextNode(" "), count);
      const description = el("p", "check-group-copy");
      description.textContent = info.description;
      heading.append(title, description);
      head.append(icon, heading);
      box.appendChild(head);
      const list = el("ul", "check-list");
      for (const finding of group) {
        const row = el("button", `check-row ${finding.severity}`) as HTMLButtonElement;
        row.type = "button";
        const badge = el("span", `check-severity ${finding.severity}`);
        badge.textContent = finding.severity === "error" ? "Error" : "Warning";
        const message = el("span", "check-message");
        message.textContent = finding.message;
        row.append(badge, message);
        const { nodeId } = finding;
        if (nodeId) {
          row.title = "Jump to layer";
          const jump = el("span", "check-jump");
          jump.appendChild(checkIcon("arrow"));
          row.appendChild(jump);
          row.addEventListener("click", () => checkHandlers.get(container)?.(nodeId));
        } else {
          row.disabled = true;
        }
        const item = el("li", "check-item");
        item.appendChild(row);
        list.appendChild(item);
      }
      box.appendChild(list);
      groups.appendChild(box);
    }
    page.appendChild(groups);
  }
  container.appendChild(page);
}

// ---------------------------------------------------------------- jsonforms

const JF_TYPES = ["Control", "VerticalLayout", "HorizontalLayout", "Group", "Categorization", "Category", "Label"];

function textField(label: string, value: string, onCommit: (value: string) => void, placeholder = ""): HTMLElement {
  const wrap = el("label", "field");
  const span = el("span");
  span.textContent = label;
  const input = document.createElement("input");
  input.value = value;
  input.placeholder = placeholder;
  input.spellcheck = false;
  input.addEventListener("change", () => onCommit(input.value));
  fieldInputs.set(wrap, input);
  wrap.append(span, input);
  return wrap;
}

/** An input that edits a JSON value; parse/validation errors show inline. */
function jsonField(label: string, value: string, onCommit: (value: unknown) => void, placeholder = ""): HTMLElement {
  const wrap = el("label", "field");
  const span = el("span");
  span.textContent = label;
  const input = document.createElement("input");
  input.value = value;
  input.placeholder = placeholder;
  input.spellcheck = false;
  const error = el("span", "field-error");
  input.addEventListener("change", () => {
    error.textContent = "";
    try {
      const parsed = input.value.trim() === "" ? undefined : (JSON.parse(input.value) as unknown);
      onCommit(parsed);
    } catch (cause) {
      error.textContent = cause instanceof Error ? cause.message : "invalid JSON";
    }
  });
  wrap.append(span, input, error);
  return wrap;
}

/** Binding editor for the selected layer: type, scope, label, options, rule. */
function renderJsonFormsInspector(editor: Editor, container: HTMLElement, node: DesignNode, dataSchema: unknown, messages: Messages | undefined): void {
  const box = section(container, "JSONForms");
  const meta = node.jsonforms;

  const apply = (mutate: (target: JsonFormsElement) => void): void => {
    editor.update((doc) => {
      const target = findNode(doc.root, node.id);
      if (!target?.jsonforms) return;
      const wasControl = target.jsonforms.type === "Control";
      mutate(target.jsonforms);
      if (target.jsonforms.type !== "Control" && wasControl) target.children = [];
      refreshLabelNode(target, messages);
      if (target.jsonforms.type === "Control") refreshControlNode(target, dataSchema, messages);
    });
  };

  const allowed = node.type === "text" ? ["Label"] : JF_TYPES.filter((type) => type !== "Label");
  if (meta && !allowed.includes(meta.type)) allowed.push(meta.type);

  if (!meta) {
    const row = el("div", "insp-row");
    row.appendChild(
      selectField(
        allowed.map((type) => [type, type] as [string, string]),
        allowed[0],
        (value) => {
          editor.update((doc) => {
            const target = findNode(doc.root, node.id);
            if (!target) return;
            target.jsonforms = value === "Control" ? { type: "Control", scope: "" } : { type: value };
            if (value === "Control") refreshControlNode(target, dataSchema, messages);
            else refreshLabelNode(target);
          });
        },
      ),
    );
    box.appendChild(row);
    const note = el("div", "jf-insp-note");
    note.textContent = "Pick an element type to bind this layer.";
    box.appendChild(note);
    return;
  }

  const typeRow = el("div", "insp-row");
  typeRow.appendChild(
    selectField(
      allowed.map((type) => [type, type] as [string, string]),
      meta.type,
      (value) =>
        apply((target) => {
          target.type = value;
          if (value === "Control" && typeof target.scope !== "string") target.scope = "";
        }),
    ),
  );
  box.appendChild(typeRow);

  if (meta.type === "Control") {
    const scopeField = textField(
      "Scope",
      typeof meta.scope === "string" ? meta.scope : "",
      (value) =>
        apply((target) => {
          if (value.trim()) target.scope = value.trim();
          else delete target.scope;
        }),
      "#/properties/query",
    );
    const scopes = dataSchema !== undefined ? propertyScopes(dataSchema) : [];
    if (scopes.length > 0) {
      const list = document.createElement("datalist");
      list.id = "jf-scope-options";
      for (const scope of scopes) {
        const option = document.createElement("option");
        option.value = scope;
        list.appendChild(option);
      }
      inputOf(scopeField)?.setAttribute("list", list.id);
      scopeField.appendChild(list);
    }
    box.appendChild(scopeField);

    const info = controlInfo(meta, dataSchema, messages);
    const note = el("div", "jf-insp-note");
    note.textContent = `${info.mui}${info.required ? " · required" : ""}${info.choices.length > 0 ? ` · ${info.choices.length} choices` : ""}`;
    box.appendChild(note);
  }

  if (meta.type === "Control" || meta.type === "Group" || meta.type === "Category" || meta.type === "Label") {
    const value = meta.type === "Label" ? String(meta.text ?? "") : typeof meta.label === "string" ? meta.label : "";
    box.appendChild(
      textField(meta.type === "Label" ? "Text" : "Label", value, (next) =>
        apply((target) => {
          if (target.type === "Label") target.text = next;
          else if (next.trim()) target.label = next;
          else delete target.label;
        }),
      ),
    );
  }

  box.appendChild(
    jsonField(
      "Options",
      meta.options ? JSON.stringify(meta.options) : "",
      (value) =>
        apply((target) => {
          if (value === undefined) delete target.options;
          else if (value === null || typeof value !== "object" || Array.isArray(value)) throw new Error("options must be a JSON object");
          else target.options = value as Record<string, unknown>;
        }),
      '{"placeholder":"Search"}',
    ),
  );

  box.appendChild(
    jsonField(
      "Rule",
      meta.rule ? JSON.stringify(meta.rule) : "",
      (value) =>
        apply((target) => {
          if (value === undefined) {
            delete target.rule;
            return;
          }
          const rule = value as { effect?: unknown; condition?: { scope?: unknown; schema?: unknown } };
          if (!rule || typeof rule !== "object" || typeof rule.effect !== "string" || !["SHOW", "HIDE", "ENABLE", "DISABLE"].includes(rule.effect)) {
            throw new Error("rule needs an effect: SHOW, HIDE, ENABLE or DISABLE");
          }
          if (!rule.condition || typeof rule.condition.scope !== "string") throw new Error("rule needs condition.scope");
          target.rule = {
            effect: rule.effect as "SHOW" | "HIDE" | "ENABLE" | "DISABLE",
            condition: { scope: rule.condition.scope, schema: rule.condition.schema ?? {} },
          };
        }),
      '{"effect":"SHOW","condition":{"scope":"#/properties/x","schema":{}}}',
    ),
  );

  if (isLayoutElement(meta)) {
    const palette = el("div", "insp-row three");
    const entries: Array<[string, string]> = [
      ["Control", "+ Field"],
      ["HorizontalLayout", "+ Row"],
      ["VerticalLayout", "+ Column"],
      ["Group", "+ Group"],
      ["Label", "+ Label"],
    ];
    for (const [type, label] of entries) {
      const button = el("button", "ghost-btn") as HTMLButtonElement;
      button.type = "button";
      button.textContent = label;
      button.addEventListener("click", () => {
        editor.update((doc) => {
          const parent = findNode(doc.root, node.id);
          if (!parent) return;
          const child = createElementNode(type === "Control" ? { type: "Control", scope: "" } : { type }, dataSchema);
          child.x = parent.stack?.pad ?? 0;
          child.y = parent.stack?.pad ?? 0;
          parent.children.push(child);
          resizeAncestors(doc, parent.id);
        });
      });
      palette.appendChild(button);
    }
    box.appendChild(palette);
  }

  const remove = el("button", "ghost-btn") as HTMLButtonElement;
  remove.type = "button";
  remove.textContent = "Remove binding";
  remove.addEventListener("click", () => {
    editor.update((doc) => {
      const target = findNode(doc.root, node.id);
      if (target) delete target.jsonforms;
    });
  });
  box.appendChild(remove);
}

// ---------------------------------------------------------------- screens

function checkboxField(label: string, checked: boolean, onChange: (value: boolean) => void): HTMLElement {
  const wrap = el("label", "field checkbox-field");
  const input = document.createElement("input");
  input.type = "checkbox";
  input.checked = checked;
  input.addEventListener("change", () => onChange(input.checked));
  const span = el("span");
  span.textContent = label;
  wrap.append(input, span);
  return wrap;
}

function goToScreen(screen: string, state?: string): void {
  window.dispatchEvent(new CustomEvent("editor:navigate", { detail: { screen, state } }));
}

/** Screen id, state, start and state variants - only for root frames. */
function renderScreenInspector(editor: Editor, container: HTMLElement, node: DesignNode): void {
  if (node.type !== "frame" || !editor.doc.root.includes(node)) return;
  const box = section(container, "Screen");

  box.appendChild(
    textField("Screen", node.screen?.id ?? "", (value) =>
      editor.update((doc) => {
        const target = findNode(doc.root, node.id);
        if (!target) return;
        const id = value.trim();
        target.screen = { ...target.screen, ...(id ? { id } : { id: undefined }) };
        if (target.screen && Object.values(target.screen).every((entry) => entry === undefined)) delete target.screen;
      }),
    ),
  );

  box.appendChild(
    textField("State", node.screen?.state ?? "", (value) =>
      editor.update((doc) => {
        const target = findNode(doc.root, node.id);
        if (!target) return;
        const state = value.trim();
        target.screen = { ...target.screen, ...(state && state !== "default" ? { state } : { state: undefined }) };
        if (target.screen && Object.values(target.screen).every((entry) => entry === undefined)) delete target.screen;
      }),
    ),
  );

  box.appendChild(
    checkboxField("Start screen", node.screen?.start === true, (value) =>
      editor.update((doc) => {
        for (const frame of doc.root) {
          if (!frame.screen?.start) continue;
          frame.screen.start = false;
        }
        const target = findNode(doc.root, node.id);
        if (!target) return;
        target.screen = { ...target.screen, start: value };
      }),
    ),
  );

  const addRow = el("div", "insp-add");
  const stateInput = document.createElement("input");
  stateInput.placeholder = "new state";
  stateInput.setAttribute("aria-label", "New state name");
  const add = el("button", "ghost-btn") as HTMLButtonElement;
  add.type = "button";
  add.textContent = "Add state";
  add.addEventListener("click", () => {
    const state = stateInput.value.trim();
    if (!state) return;
    let created = "";
    editor.update((doc) => {
      created = addScreenState(doc, node.id, state)?.id ?? "";
    });
    if (created) {
      editor.select([created]);
      stateInput.value = "";
    }
  });
  addRow.append(stateInput, add);
  box.appendChild(addRow);
}

/** Navigation target of the selected layer, with a canvas picker. */
function renderLinkInspector(editor: Editor, container: HTMLElement, node: DesignNode): void {
  const box = section(container, "Link");
  const screens = editorFlow(editor).screens;
  const target = node.link?.screen ?? "";

  const options: Array<[string, string]> = [["", "No link"], ...screens.map((screen) => [screen.id, screen.id] as [string, string])];
  if (target && !screens.some((screen) => screen.id === target)) options.push([target, `${target} (missing)`]);

  const row = el("div", "insp-row");
  row.appendChild(
    selectField(options, target, (value) =>
      editor.update((doc) => {
        const selected = findNode(doc.root, node.id);
        if (!selected) return;
        if (!value) {
          delete selected.link;
          return;
        }
        const state = selected.link?.state;
        const known = readFlow(doc)
          .screens.find((screen) => screen.id === value)
          ?.states.some((entry) => entry.name === state);
        selected.link = state && known ? { screen: value, state } : { screen: value };
      }),
    ),
  );

  const targetScreen = screens.find((screen) => screen.id === target);
  const stateOptions: Array<[string, string]> = [
    ["", "any state"],
    ...(targetScreen?.states.map((state) => [state.name, state.name] as [string, string]) ?? []),
  ];
  row.appendChild(
    selectField(stateOptions, node.link?.state ?? "", (value) =>
      editor.update((doc) => {
        const selected = findNode(doc.root, node.id);
        if (!selected?.link) return;
        selected.link = value ? { ...selected.link, state: value } : { screen: selected.link.screen };
      }),
    ),
  );
  box.appendChild(row);

  const actions = el("div", "insp-row link-actions");
  const pick = el("button", "ghost-btn") as HTMLButtonElement;
  pick.type = "button";
  pick.textContent = "Pick target";
  pick.title = "Link mode: click a screen frame on the canvas";
  pick.addEventListener("click", () => {
    editor.tool = "link";
    editor.emit();
  });
  actions.appendChild(pick);

  if (target) {
    const go = el("button", "ghost-btn") as HTMLButtonElement;
    go.type = "button";
    go.textContent = "Go";
    go.addEventListener("click", () => goToScreen(target, node.link?.state));
    actions.appendChild(go);

    const clear = el("button", "ghost-btn") as HTMLButtonElement;
    clear.type = "button";
    clear.textContent = "Clear";
    clear.addEventListener("click", () =>
      editor.update((doc) => {
        const selected = findNode(doc.root, node.id);
        if (selected) delete selected.link;
      }),
    );
    actions.appendChild(clear);
  }
  box.appendChild(actions);

  if (!target) {
    const note = el("div", "jf-insp-note");
    note.textContent = "Pick a screen, or press L and click one on the canvas.";
    box.appendChild(note);
  }
}

/** Picture of the selected image layer: upload, replace, fit, crop or convert. */
function renderImageInspector(editor: Editor, container: HTMLElement, node: DesignNode): void {
  const box = section(container, "Image");
  const url = imageOf(editor.doc, node);
  const preview = el("div", "insp-image-preview");
  if (url) {
    const img = document.createElement("img");
    img.src = url;
    img.alt = node.name;
    preview.appendChild(img);
  } else {
    const icon = el("span", "insp-image-empty");
    icon.innerHTML =
      '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4.5" width="18" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="M4.8 17l5.2-4.4 3.8 3.2 2.6-2.2 3 2.8"/></svg><span>No picture yet</span>';
    preview.appendChild(icon);
  }
  box.appendChild(preview);

  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/png,image/jpeg,image/gif,image/webp,image/svg+xml";
  input.className = "sr-only";
  input.setAttribute("aria-label", "Choose an image");
  const error = el("div", "insp-image-error");
  error.hidden = true;
  const fail = (message: string): void => {
    error.textContent = message;
    error.hidden = false;
  };

  const actions = el("div", "insp-actions");
  const pick = ghostButton(url ? "Replace image…" : "Choose image…", "Embed a picture in the design", () => input.click());
  actions.appendChild(pick);
  if (url) {
    actions.appendChild(
      ghostButton("Remove picture", "Remove the embedded picture", () =>
        updateSelected(editor, (target) => {
          delete target.image;
        }),
      ),
    );
  }
  box.append(input, actions, error);

  box.appendChild(
    labeledSelect(
      "Fit",
      [
        ["contain", "Contain"],
        ["cover", "Cover"],
        ["fill", "Stretch"],
      ],
      node.imageFit ?? "contain",
      (value) =>
        updateSelected(editor, (target) => {
          if (value === "contain") delete target.imageFit;
          else target.imageFit = value as ImageFit;
        }),
    ),
  );
  const focus = node.imageFocus ?? { x: 0.5, y: 0.5 };
  const setFocus = (axis: "x" | "y", value: number): void => {
    const next = { ...focus, [axis]: Math.max(0, Math.min(1, value)) };
    updateSelected(editor, (target) => {
      if (next.x === 0.5 && next.y === 0.5) delete target.imageFocus;
      else target.imageFocus = next;
    });
  };
  const focusRow = el("div", "insp-row");
  focusRow.append(
    stepInput(
      numberField("Focus X", focus.x, (value) => setFocus("x", value)),
      "0.05",
    ),
    stepInput(
      numberField("Focus Y", focus.y, (value) => setFocus("y", value)),
      "0.05",
    ),
  );
  box.appendChild(focusRow);

  const crop = node.imageCrop ?? { x: 0, y: 0, w: 1, h: 1 };
  const setCrop = (axis: "x" | "y" | "w" | "h", value: number): void => {
    const next = { ...crop, [axis]: value };
    const x = Math.max(0, Math.min(1, next.x));
    const y = Math.max(0, Math.min(1, next.y));
    const w = Math.max(0.01, Math.min(1 - x, next.w));
    const h = Math.max(0.01, Math.min(1 - y, next.h));
    updateSelected(editor, (target) => {
      if (x === 0 && y === 0 && w === 1 && h === 1) delete target.imageCrop;
      else
        target.imageCrop = { x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000, w: Math.round(w * 1000) / 1000, h: Math.round(h * 1000) / 1000 };
    });
  };
  const cropRow = el("div", "insp-row");
  cropRow.append(
    stepInput(
      numberField("Crop X", crop.x, (value) => setCrop("x", value)),
      "0.05",
    ),
    stepInput(
      numberField("Crop Y", crop.y, (value) => setCrop("y", value)),
      "0.05",
    ),
  );
  const cropRow2 = el("div", "insp-row");
  cropRow2.append(
    stepInput(
      numberField("Crop W", crop.w, (value) => setCrop("w", value)),
      "0.05",
    ),
    stepInput(
      numberField("Crop H", crop.h, (value) => setCrop("h", value)),
      "0.05",
    ),
  );
  box.append(cropRow, cropRow2);

  if (url) {
    const cropActions = el("div", "insp-actions");
    cropActions.appendChild(
      ghostButton(editor.cropId === node.id ? "Done cropping" : "Crop on canvas", "Drag the crop handles on the canvas", () => {
        editor.cropId = editor.cropId === node.id ? null : node.id;
        editor.emit();
      }),
    );
    if (node.imageCrop) {
      cropActions.appendChild(
        ghostButton("Reset crop", "Show the whole picture again", () =>
          updateSelected(editor, (target) => {
            delete target.imageCrop;
          }),
        ),
      );
    }
    box.appendChild(cropActions);
  }

  if (url && /^data:image\/svg\+xml/i.test(url)) {
    const convert = ghostButton("Convert to editable layers", "Turn this SVG into frames, shapes and text", () => {
      const source = decodeSvgDataUrl(url);
      if (!source) return;
      const parsed = parseSvgLayers(source, { name: node.name, x: node.x, y: node.y, width: node.w, height: node.h });
      if (parsed.fallback || !parsed.frame) {
        window.dispatchEvent(new CustomEvent("editor:toast", { detail: { message: parsed.reason ?? "This SVG cannot be split into layers yet" } }));
        return;
      }
      const frame = parsed.frame;
      editor.update((doc) => {
        const parent = findParent(doc.root, node.id);
        const siblings = parent ? parent.children : doc.root;
        const index = siblings.findIndex((entry) => entry.id === node.id);
        if (index >= 0) siblings.splice(index, 1, frame);
        else siblings.push(frame);
      });
      editor.select([frame.id]);
    });
    box.appendChild(convert);
  }

  input.addEventListener("change", () => {
    const file = input.files?.[0];
    if (!file) return;
    error.hidden = true;
    if (file.size > 4_000_000) {
      fail("That image is larger than 4 MB - pick a smaller one.");
      input.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const value = String(reader.result ?? "");
      if (!IMAGE_URL.test(value)) {
        fail("That file is not a PNG, JPEG, GIF, WebP or SVG image.");
        return;
      }
      editor.update((doc) => {
        const target = findNode(doc.root, node.id);
        if (!target) return;
        const name = embedImage(doc, file.name, value);
        target.image = name;
        if (!target.name || target.name === "Image") target.name = file.name.replace(/\.[^.]+$/, "");
      });
    };
    reader.onerror = () => fail("Could not read that image.");
    reader.readAsDataURL(file);
  });
}

/** Icon library, variant and name of the selected icon layer. */
function renderIconInspector(editor: Editor, container: HTMLElement, node: DesignNode): void {
  const box = section(container, "Icon");
  const ref: IconRef = node.icon ?? { library: "mui", name: "Star", variant: "filled" };
  if (ref.library === "mui" && !icons.muiReady()) void icons.loadMui();
  icons.ensure([ref]);

  const setIcon = (next: IconRef): void => {
    editor.update((doc) => {
      const target = findNode(doc.root, node.id);
      if (!target) return;
      target.icon = next;
      target.name = next.library === "mui" ? next.name : `${next.set}:${next.name}`;
    });
  };

  const previewRow = el("div", "insp-icon-preview");
  const preview = document.createElementNS(SVG_NS, "svg") as SVGElement;
  preview.setAttribute("aria-hidden", "true");
  const glyph = icons.glyph(ref);
  preview.setAttribute("viewBox", glyph ? `0 0 ${glyph.width} ${glyph.height}` : "0 0 24 24");
  if (glyph) preview.innerHTML = glyph.body;
  const caption = el("span", "insp-icon-caption");
  caption.textContent = node.icon ? iconLabel(ref) : "No icon yet";
  previewRow.append(preview, caption);
  box.appendChild(previewRow);

  const librarySeg = el("div", "seg");
  for (const [value, label] of [
    ["mui", "MUI"],
    ["iconify", "Iconify"],
  ] as const) {
    const button = el("button", ref.library === value ? "active" : "") as HTMLButtonElement;
    button.type = "button";
    button.textContent = label;
    button.addEventListener("click", () => {
      if (ref.library === value) return;
      setIcon(value === "mui" ? { library: "mui", name: "Star", variant: "filled" } : { library: "iconify", set: "mdi", name: "star" });
    });
    librarySeg.appendChild(button);
  }
  box.appendChild(librarySeg);

  if (ref.library === "mui") {
    box.appendChild(
      selectField(
        MUI_VARIANTS.map((variant) => [variant, MUI_VARIANT_LABELS[variant]] as [string, string]),
        isMuiVariant(ref.variant) ? ref.variant : "filled",
        (value) => {
          if (isMuiVariant(value)) setIcon({ ...ref, variant: value });
        },
      ),
    );
    const nameField = textField(
      "Name",
      ref.name,
      (value) => {
        const name = value.trim();
        if (name) setIcon({ ...ref, name });
      },
      "Home",
    );
    const names = icons.muiNames();
    if (names.length > 0) {
      const list = document.createElement("datalist");
      list.id = "icon-name-options";
      for (const name of names) {
        const option = document.createElement("option");
        option.value = name;
        list.appendChild(option);
      }
      inputOf(nameField)?.setAttribute("list", list.id);
      nameField.appendChild(list);
    }
    box.appendChild(nameField);
  } else {
    box.appendChild(
      textField(
        "Set",
        ref.set,
        (value) => {
          const set = value.trim();
          if (set) setIcon({ ...ref, set });
        },
        "mdi",
      ),
    );
    box.appendChild(
      textField(
        "Name",
        ref.name,
        (value) => {
          const name = value.trim();
          if (name) setIcon({ ...ref, name });
        },
        "home",
      ),
    );
  }

  box.appendChild(
    colorField(editor, node.textColor, (value) =>
      updateSelected(editor, (target) => {
        target.textColor = value;
      }),
    ),
  );

  const browse = el("button", "ghost-btn") as HTMLButtonElement;
  browse.type = "button";
  browse.textContent = "Browse all icons";
  browse.addEventListener("click", () => window.dispatchEvent(new CustomEvent("editor:open-icons", { detail: { ref } })));
  box.appendChild(browse);
}

/** What a main version or a copy can do; offered for the parts of a copy too. */
function renderComponentInspector(editor: Editor, container: HTMLElement, node: DesignNode, copy: DesignNode | null): void {
  if (!node.master && !copy) return;
  const target = section(container, "Component");
  const note = el("p", "insp-note");
  const actions = el("div", "insp-buttons");
  const button = (label: string, run: () => void, isDisabled = false): void => {
    const element = el("button", "ghost-btn small") as HTMLButtonElement;
    element.type = "button";
    element.textContent = label;
    element.disabled = isDisabled;
    element.addEventListener("click", run);
    actions.appendChild(element);
  };
  if (copy) {
    const master = mastersOf(editor.doc).get(copy.instance!);
    const count = countOverrides(editor, copy);
    note.textContent = `Copy of ${copy.instance}${count > 0 ? `, ${count} ${count === 1 ? "layer" : "layers"} set differently` : ""}. Texts, colors and links can differ; the rest follows the main version.`;
    button("Go to main version", () => {
      if (master) window.dispatchEvent(new CustomEvent("editor:jump", { detail: { id: master.id } }));
    });
    button("Reset changes", () => resetCopy(editor, copy.id), count === 0 && copy.w === master?.w && copy.h === master?.h);
    button("Detach copy", () => detachCopy(editor, copy.id));
    target.append(note, actions);
    if (master?.properties?.length) renderCopyProperties(editor, container, copy, master);
    return;
  }

  target.appendChild(
    textField("Name", node.master!, (value) => {
      const name = value.trim();
      if (!name || name === node.master || mastersOf(editor.doc).has(name)) {
        editor.emit();
        return;
      }
      updateSelected(editor, (selected) => {
        selected.master = name;
      });
    }),
  );
  note.textContent = "Every change here is made in all copies as well.";
  button("Dissolve component", () => dissolveComponent(editor, node.master!));
  target.append(note, actions);
  renderMasterProperties(editor, container, node);
}

/** Named properties of a main version, with defaults and variant options. */
function renderMasterProperties(editor: Editor, container: HTMLElement, master: DesignNode): void {
  const box = section(container, "Properties");
  const hint = el("p", "insp-note");
  hint.textContent = "Copies can set these values without losing the link to the main version.";
  box.appendChild(hint);
  const properties = master.properties ?? [];
  const keys = [...partKeys(master)].map(([key, part]) => [key, part] as const);
  const partOptions: Array<[string, string]> = [
    ["", "(main layer)"],
    ...keys.map(([key, part]) => [key, part.slot ? `${key} · slot ${part.slot}` : key] as [string, string]),
  ];

  const update = (mutate: (list: ComponentProperty[], target: DesignNode) => void): void => {
    editor.update((doc) => {
      const target = findNode(doc.root, master.id);
      if (!target) return;
      const list = structuredClone(target.properties ?? []);
      mutate(list, target);
      if (list.length > 0) target.properties = list;
      else delete target.properties;
    });
  };

  const uniqueName = (base: string): string => {
    const taken = new Set(properties.map((property) => property.name));
    if (!taken.has(base)) return base;
    for (let count = 2; ; count += 1) {
      const name = `${base} ${count}`;
      if (!taken.has(name)) return name;
    }
  };

  properties.forEach((property, index) => {
    const card = el("div", "prop-card");
    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.value = property.name;
    nameInput.title = "Property name";
    nameInput.setAttribute("aria-label", "Property name");
    nameInput.addEventListener("change", () => {
      const next = nameInput.value.trim();
      if (!next || (next !== property.name && properties.some((entry) => entry.name === next))) {
        editor.emit();
        return;
      }
      editor.update((doc) => {
        const target = findNode(doc.root, master.id);
        if (!target?.properties?.[index]) return;
        const old = target.properties[index].name;
        target.properties[index].name = next;
        const instanceName = target.master;
        walkNodes(doc.root, (entry) => {
          if (entry.instance !== instanceName || !entry.props || !(old in entry.props)) return;
          const props = { ...entry.props };
          props[next] = props[old];
          delete props[old];
          entry.props = props;
        });
      });
    });
    const typeSelect = document.createElement("select");
    typeSelect.title = "Property type";
    typeSelect.setAttribute("aria-label", "Property type");
    for (const type of ["text", "image", "color", "boolean", "size"] as const) {
      const option = document.createElement("option");
      option.value = type;
      option.textContent = type;
      if (type === property.type) option.selected = true;
      typeSelect.appendChild(option);
    }
    typeSelect.addEventListener("change", () =>
      update((list) => {
        list[index].type = typeSelect.value as ComponentProperty["type"];
      }),
    );
    const partSelect = document.createElement("select");
    partSelect.title = "Layer the property sets";
    partSelect.setAttribute("aria-label", "Property part");
    for (const [value, label] of partOptions) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = label;
      if (value === (property.part ?? "")) option.selected = true;
      partSelect.appendChild(option);
    }
    // Keep a part that no longer exists selectable so it is not silently lost.
    if (property.part && !partOptions.some(([value]) => value === property.part)) {
      const option = document.createElement("option");
      option.value = property.part;
      option.textContent = `${property.part} (missing)`;
      option.selected = true;
      partSelect.appendChild(option);
    }
    partSelect.addEventListener("change", () =>
      update((list) => {
        if (partSelect.value) list[index].part = partSelect.value;
        else delete list[index].part;
      }),
    );
    card.append(nameInput, typeSelect, partSelect);

    const fieldInput = document.createElement("input");
    fieldInput.type = "text";
    fieldInput.placeholder = "field (auto)";
    fieldInput.value = property.field ?? "";
    fieldInput.title = "Field on that layer";
    fieldInput.setAttribute("aria-label", "Property field");
    fieldInput.addEventListener("change", () =>
      update((list) => {
        const field = fieldInput.value.trim();
        if (field) list[index].field = field;
        else delete list[index].field;
      }),
    );
    card.appendChild(fieldInput);

    if (property.type === "boolean") {
      card.appendChild(
        checkboxField("Default", property.default === true, (value) =>
          update((list) => {
            list[index].default = value;
          }),
        ),
      );
    } else if (property.type === "color") {
      card.appendChild(
        colorField(editor, typeof property.default === "string" ? property.default : "#000000", (value) =>
          update((list) => {
            list[index].default = value;
          }),
        ),
      );
    } else {
      const defaultInput = document.createElement("input");
      defaultInput.type = "text";
      defaultInput.placeholder = "default";
      defaultInput.value = property.default === undefined ? "" : String(property.default);
      defaultInput.title = "Default value";
      defaultInput.setAttribute("aria-label", "Property default");
      defaultInput.addEventListener("change", () => {
        const raw = defaultInput.value.trim();
        update((list) => {
          if (raw === "") delete list[index].default;
          else if (property.type === "size" && /^-?\d+(?:\.\d+)?$/.test(raw)) list[index].default = Number(raw);
          else list[index].default = raw;
        });
      });
      card.appendChild(defaultInput);
    }

    const optionsInput = document.createElement("input");
    optionsInput.type = "text";
    optionsInput.placeholder = "options: small, medium, large";
    optionsInput.value = (property.options ?? []).join(", ");
    optionsInput.title = "Variant options, separated by commas";
    optionsInput.setAttribute("aria-label", "Property options");
    optionsInput.addEventListener("change", () =>
      update((list) => {
        const options = optionsInput.value
          .split(",")
          .map((entry) => entry.trim())
          .filter(Boolean);
        if (options.length > 0) list[index].options = options;
        else delete list[index].options;
      }),
    );
    card.appendChild(optionsInput);

    const valuesInput = document.createElement("input");
    valuesInput.type = "text";
    valuesInput.placeholder = 'values: {"small":12}';
    valuesInput.value = property.values ? JSON.stringify(property.values) : "";
    valuesInput.title = "Map options to layer values as JSON";
    valuesInput.setAttribute("aria-label", "Property values");
    valuesInput.addEventListener("change", () => {
      const raw = valuesInput.value.trim();
      if (raw === "") {
        update((list) => {
          delete list[index].values;
        });
        return;
      }
      try {
        const parsed = JSON.parse(raw) as unknown;
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
        const values: Record<string, string | number | boolean> = {};
        for (const [key, value] of Object.entries(parsed)) {
          if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") values[key] = value;
        }
        update((list) => {
          list[index].values = values;
        });
      } catch {
        editor.emit();
      }
    });
    card.appendChild(valuesInput);

    card.appendChild(
      ghostButton("×", "Remove property", () =>
        update((list) => {
          list.splice(index, 1);
        }),
      ),
    );
    box.appendChild(card);
  });

  const add = el("div", "insp-actions");
  add.appendChild(
    ghostButton("Add property", "Expose a value copies can set", () => {
      const firstText = keys.find(([, part]) => part.type === "text");
      const firstImage = keys.find(([, part]) => part.image !== undefined);
      const choice = (type: ComponentProperty["type"]): ComponentProperty => {
        const partNode = type === "text" || type === "size" ? firstText?.[1] : type === "image" ? firstImage?.[1] : master;
        if (type === "boolean") return { name: uniqueName("shown"), type, default: true };
        if (type === "size")
          return {
            name: uniqueName("size"),
            type,
            ...(firstText ? { part: firstText[0] } : {}),
            default: partNode?.fontSize ?? 16,
            options: ["small", "medium", "large"],
          };
        if (type === "color") return { name: uniqueName("color"), type, default: master.fill === "none" ? "#000000" : master.fill };
        if (type === "image") return { name: uniqueName("picture"), type, ...(firstImage ? { part: firstImage[0] } : {}), default: partNode?.image ?? "" };
        return { name: uniqueName("label"), type, ...(firstText ? { part: firstText[0] } : {}), default: partNode?.text ?? "" };
      };
      const nextType: ComponentProperty["type"] = firstText ? "text" : "color";
      editor.update((doc) => {
        const target = findNode(doc.root, master.id);
        if (!target) return;
        const list = [...(target.properties ?? [])];
        list.push(choice(nextType));
        target.properties = list;
      });
    }),
  );
  box.appendChild(add);
}

/** Controls for the property values of one copy. */
function renderCopyProperties(editor: Editor, container: HTMLElement, copy: DesignNode, master: DesignNode): void {
  const box = section(container, "Properties");
  const updateProps = (name: string, value: string | number | boolean | undefined, fallback: string | number | boolean | undefined): void => {
    editor.update((doc) => {
      const target = findNode(doc.root, copy.id);
      if (!target?.instance) return;
      const freshMaster = mastersOf(doc).get(target.instance);
      if (!freshMaster) return;
      const props = { ...(target.props ?? {}) };
      if (value === undefined || value === fallback) delete props[name];
      else props[name] = value;
      setInstanceProps(freshMaster, target, props);
    });
  };
  for (const property of master.properties ?? []) {
    const current = copy.props?.[property.name] ?? property.default;
    if (property.type === "boolean") {
      box.appendChild(checkboxField(property.name, Boolean(current), (value) => updateProps(property.name, value, property.default)));
    } else if (property.type === "color") {
      const row = el("div", "insp-row");
      const label = el("div", "insp-note");
      label.style.gridColumn = "1 / -1";
      label.style.margin = "0";
      label.textContent = property.name;
      row.appendChild(colorField(editor, typeof current === "string" ? current : "#000000", (value) => updateProps(property.name, value, property.default)));
      box.append(label, row);
    } else if (property.type === "size" && property.options && property.options.length > 0) {
      box.appendChild(
        labeledSelect(
          property.name,
          property.options.map((option) => [option, option] as [string, string]),
          String(current ?? property.options[0]),
          (value) => updateProps(property.name, value, property.default),
        ),
      );
    } else if (property.type === "size") {
      box.appendChild(
        numberField(property.name, typeof current === "number" ? current : Number(current ?? 16), (value) =>
          updateProps(property.name, value, property.default),
        ),
      );
    } else {
      const field = textField(
        property.name,
        current === undefined ? "" : String(current),
        (value) => updateProps(property.name, value, property.default),
        property.type === "image" ? "image name" : "",
      );
      box.appendChild(field);
    }
  }
}

/** Marks a frame inside a main version as a named slot. */
function renderSlotInspector(editor: Editor, container: HTMLElement, node: DesignNode, ancestors: DesignNode[]): void {
  if (node.type !== "frame") return;
  const inMaster = ancestors.some((ancestor) => Boolean(ancestor.master));
  if (!inMaster && node.slot === undefined) return;
  const box = section(container, "Slot");
  if (inMaster) {
    box.appendChild(
      textField(
        "Slot name",
        node.slot ?? "",
        (value) =>
          updateSelected(editor, (target) => {
            const name = value.trim();
            if (name) target.slot = name;
            else delete target.slot;
          }),
        "content",
      ),
    );
    const hint = el("p", "insp-note");
    hint.textContent = "Slot frames can be swapped for other content in copies.";
    box.appendChild(hint);
  } else {
    const hint = el("p", "insp-note");
    hint.textContent = `Slot "${node.slot}" from the main version.`;
    box.appendChild(hint);
  }
}

/** Shows the position and size of a layer while it is dragged, without rebuilding the inspector. */
const geometryInputs = new WeakMap<HTMLElement, Partial<Record<"x" | "y" | "w" | "h", HTMLInputElement>>>();

export function syncInspectorGeometry(editor: Editor, container: HTMLElement): void {
  if (editor.selection.size !== 1) return;
  const node = editor.layout().get(editor.selectedIds()[0])?.node;
  if (!node) return;
  const inputs = geometryInputs.get(container);
  if (!inputs) return;
  for (const key of ["x", "y", "w", "h"] as const) {
    const input = inputs[key];
    if (!input) continue;
    const value = String(node[key]);
    if (input.value !== value) input.value = value;
  }
}

function renderSizingInspector(editor: Editor, container: HTMLElement, node: DesignNode): void {
  const sizingSection = section(container, "Sizing and constraints");
  const setSizing = (axis: "x" | "y", value: SizingMode): void => {
    updateSelected(editor, (target) => {
      const sizing = { ...(target.sizing ?? {}) };
      if (value === "fixed") delete sizing[axis];
      else sizing[axis] = value;
      if ((sizing.x && sizing.x !== "fixed") || (sizing.y && sizing.y !== "fixed")) target.sizing = sizing;
      else delete target.sizing;
    });
  };
  const sizingRow = el("div", "insp-row");
  sizingRow.append(
    labeledSelect(
      "Width",
      [
        ["fixed", "Fixed"],
        ["fill", "Fill"],
        ["hug", "Hug"],
      ],
      node.sizing?.x ?? "fixed",
      (value) => setSizing("x", value as SizingMode),
    ),
    labeledSelect(
      "Height",
      [
        ["fixed", "Fixed"],
        ["fill", "Fill"],
        ["hug", "Hug"],
      ],
      node.sizing?.y ?? "fixed",
      (value) => setSizing("y", value as SizingMode),
    ),
  );
  sizingSection.appendChild(sizingRow);
  const setLimit = (key: "minW" | "maxW" | "minH" | "maxH", value: number | undefined): void => {
    updateSelected(editor, (target) => {
      if (value === undefined) delete target[key];
      else target[key] = Math.max(0, value);
    });
  };
  const widthLimits = el("div", "insp-row");
  widthLimits.append(
    optionalNumberField("Min W", node.minW, (value) => setLimit("minW", value)),
    optionalNumberField("Max W", node.maxW, (value) => setLimit("maxW", value)),
  );
  const heightLimits = el("div", "insp-row");
  heightLimits.append(
    optionalNumberField("Min H", node.minH, (value) => setLimit("minH", value)),
    optionalNumberField("Max H", node.maxH, (value) => setLimit("maxH", value)),
  );
  sizingSection.append(widthLimits, heightLimits);
}

export function renderInspector(editor: Editor, container: HTMLElement, framework: Framework = "mui"): void {
  const ids = editor.selectedIds();
  const layout = editor.layout();
  const singleEntry = ids.length === 1 ? layout.get(ids[0]) : undefined;
  const singleNode = ids.length === 1 ? (singleEntry?.node ?? findNode(editor.doc.root, ids[0])) : null;
  const iconRevision = singleNode?.type === "icon" ? icons.revision : 0;
  if (!staleFor(container, editor, `${editor.docRevision}:${selectionKey(editor)}:${editor.cropId ?? ""}:${iconRevision}:${framework}`)) return;
  container.replaceChildren();
  geometryInputs.delete(container);

  if (ids.length === 0) {
    const empty = el("div", "insp-empty");
    const brandSrc = brandMarkSrc().replace(/&/g, "&amp;").replace(/"/g, "&quot;");
    empty.innerHTML =
      `<div class="insp-empty-brand"><img src="${brandSrc}" alt="" width="24" height="24" /><strong>Slate</strong></div>` +
      '<p class="insp-empty-tagline">Design lives next to code</p>' +
      '<p class="insp-empty-hint">Select a layer on the canvas to edit its layout, type and style.</p>' +
      '<div class="insp-empty-keys"><kbd>V</kbd> select &nbsp; <kbd>R</kbd> rectangle &nbsp; <kbd>T</kbd> text<br />' +
      "<kbd>Space</kbd>+drag to pan &nbsp; <kbd>Ctrl</kbd>+scroll to zoom<br />" +
      "<kbd>?</kbd> all shortcuts</div>";
    container.appendChild(empty);
    return;
  }

  if (ids.length > 1) {
    const title = el("div", "insp-title");
    const name = el("span");
    name.textContent = `${ids.length} layers`;
    title.appendChild(name);
    container.appendChild(title);
    const selectedNodes = ids.map((id) => layout.get(id)?.node ?? findNode(editor.doc.root, id)).filter((entry): entry is DesignNode => entry !== null);
    if (selectedNodes.length > 0) {
      const shared = section(container, "Shared");
      const first = selectedNodes[0];
      const appearance = el("div", "insp-row");
      appearance.append(
        colorField(editor, first.fill, (value) =>
          updateSelected(editor, (target) => {
            target.fill = value;
          }),
        ),
        numberField("R", first.radius, (value) =>
          updateSelected(editor, (target) => {
            target.radius = Math.max(0, value);
          }),
        ),
      );
      shared.appendChild(appearance);
      shared.appendChild(
        numberField("Opacity", first.opacity, (value) =>
          updateSelected(editor, (target) => {
            target.opacity = Math.min(1, Math.max(0, value));
          }),
        ),
      );
      const texts = selectedNodes.filter((entry) => entry.type === "text");
      if (texts.length > 0) {
        const firstText = texts[0];
        const typography = el("div", "insp-row");
        typography.append(
          numberField("Size", firstText.fontSize, (value) =>
            updateSelected(editor, (target) => {
              if (target.type === "text") target.fontSize = Math.max(1, value);
            }),
          ),
          numberField("Weight", firstText.fontWeight, (value) =>
            updateSelected(editor, (target) => {
              if (target.type === "text") target.fontWeight = Math.min(900, Math.max(100, value));
            }),
          ),
        );
        shared.appendChild(typography);
        const spacing = el("div", "insp-row");
        spacing.append(
          stepInput(
            numberField("Line height", firstText.lineHeight ?? 1.3, (value) =>
              updateSelected(editor, (target) => {
                if (target.type === "text" && value > 0) target.lineHeight = value;
              }),
            ),
            "0.1",
          ),
          numberField("Spacing", firstText.letterSpacing ?? 0, (value) =>
            updateSelected(editor, (target) => {
              if (target.type === "text") target.letterSpacing = value;
            }),
          ),
        );
        shared.appendChild(spacing);
        const textColorRow = el("div", "insp-row");
        textColorRow.appendChild(
          colorField(editor, firstText.textColor, (value) =>
            updateSelected(editor, (target) => {
              if (target.type === "text") target.textColor = value;
            }),
          ),
        );
        shared.appendChild(textColorRow);
      }
    }
    const sectionAlign = section(container, "Align");
    const grid = el("div", "insp-row three");
    const modes: Array<["left" | "hcenter" | "right" | "top" | "vcenter" | "bottom", string]> = [
      ["left", "Left"],
      ["hcenter", "Center"],
      ["right", "Right"],
      ["top", "Top"],
      ["vcenter", "Middle"],
      ["bottom", "Bottom"],
    ];
    for (const [mode, label] of modes) {
      const button = el("button", "ghost-btn") as HTMLButtonElement;
      button.type = "button";
      button.textContent = label;
      button.style.fontSize = "11.5px";
      button.style.padding = "4px 6px";
      button.addEventListener("click", () => align(editor, mode));
      grid.appendChild(button);
    }
    sectionAlign.appendChild(grid);
    const button = (label: string, title: string, onClick: () => void): HTMLButtonElement => {
      const element = el("button", "ghost-btn") as HTMLButtonElement;
      element.type = "button";
      element.textContent = label;
      element.title = title;
      element.addEventListener("click", onClick);
      return element;
    };
    if (ids.length > 2) {
      const spacing = el("div", "insp-row");
      for (const [axis, label] of [
        ["x", "Space ↔"],
        ["y", "Space ↕"],
      ] as const) {
        spacing.appendChild(button(label, "Equal gaps between the outermost layers", () => editor.update((doc) => distributeLayers(doc, ids, axis))));
      }
      sectionAlign.appendChild(spacing);
    }
    const actions = el("div", "insp-actions");
    actions.appendChild(button("Group", "Wrap the layers in a frame (Cmd+G)", () => groupSelection(editor)));
    const del = el("button", "ghost-btn") as HTMLButtonElement;
    del.textContent = "Delete";
    del.addEventListener("click", () => deleteSelection(editor));
    actions.appendChild(del);
    container.appendChild(actions);
    return;
  }

  const node = singleNode;
  if (!node) return;
  const entry = layout.get(node.id);
  const ancestors: DesignNode[] = [];
  let cursor = entry;
  let complete = Boolean(entry);
  while (cursor?.parentId) {
    const parentEntry = layout.get(cursor.parentId);
    if (!parentEntry) {
      complete = false;
      break;
    }
    ancestors.push(parentEntry.node);
    cursor = parentEntry;
  }
  if (!complete) {
    ancestors.length = 0;
    let fallback = findParent(editor.doc.root, node.id);
    while (fallback) {
      ancestors.push(fallback);
      fallback = findParent(editor.doc.root, fallback.id);
    }
  }
  const parent = ancestors[0] ?? null;
  const copy =
    [...ancestors]
      .reverse()
      .concat(node)
      .find((candidate) => Boolean(candidate.instance)) ?? null;

  const title = el("div", "insp-title");
  const nameInput = document.createElement("input");
  nameInput.value = node.name;
  nameInput.setAttribute("aria-label", "Layer name");
  nameInput.addEventListener("change", () => {
    editor.update((doc) => {
      const target = findNode(doc.root, node.id);
      if (target) target.name = nameInput.value.trim() || target.name;
    });
  });
  const kind = el("span", "kind");
  kind.textContent = node.type;
  title.append(nameInput, kind);
  container.appendChild(title);

  const geometry = section(container, "Position and size");
  const row1 = el("div", "insp-row");
  const xField = numberField("X", node.x, (value) =>
    updateSelected(editor, (target) => {
      target.x = value;
    }),
  );
  const yField = numberField("Y", node.y, (value) =>
    updateSelected(editor, (target) => {
      target.y = value;
    }),
  );
  row1.append(xField, yField);
  const row2 = el("div", "insp-row");
  const wField = numberField("W", node.w, (value) =>
    updateSelected(editor, (target) => {
      target.w = Math.max(1, value);
    }),
  );
  const hField = numberField("H", node.h, (value) =>
    updateSelected(editor, (target) => {
      target.h = Math.max(1, value);
    }),
  );
  row2.append(wField, hField);
  geometryInputs.set(container, { x: inputOf(xField), y: inputOf(yField), w: inputOf(wField), h: inputOf(hField) });
  geometry.append(row1, row2);
  if (parent && !parent.stack) {
    const centerRow = el("div", "insp-row");
    for (const [axis, label] of [
      ["x", "Center ↔"],
      ["y", "Center ↕"],
    ] as const) {
      const button = el("button", "ghost-btn") as HTMLButtonElement;
      button.type = "button";
      button.textContent = label;
      button.title = `Center ${axis === "x" ? "horizontally" : "vertically"} in the parent frame`;
      button.addEventListener("click", () => editor.update((doc) => centerInParent(doc, node.id, axis)));
      centerRow.appendChild(button);
    }
    geometry.appendChild(centerRow);
  }

  const appearance = section(container, "Appearance");
  const fillRow = el("div", "insp-row");
  fillRow.append(
    colorField(editor, node.fill, (value) =>
      updateSelected(editor, (target) => {
        target.fill = value;
      }),
    ),
    numberField("R", node.radius, (value) =>
      updateSelected(editor, (target) => {
        target.radius = Math.max(0, value);
      }),
    ),
  );
  appearance.append(fillRow);
  const appearanceRow = el("div", "insp-row");
  appearanceRow.append(
    numberField("Opacity", node.opacity, (value) =>
      updateSelected(editor, (target) => {
        target.opacity = Math.min(1, Math.max(0, value));
      }),
    ),
  );
  appearance.append(appearanceRow);

  if (node.type === "text") {
    const textSection = section(container, "Text");
    const textRow = el("div", "insp-row");
    textRow.append(
      numberField("Size", node.fontSize, (value) =>
        updateSelected(editor, (target) => {
          target.fontSize = Math.max(1, value);
        }),
      ),
      numberField("Weight", node.fontWeight, (value) =>
        updateSelected(editor, (target) => {
          target.fontWeight = Math.min(900, Math.max(100, value));
        }),
      ),
    );
    textSection.appendChild(textRow);
    const colorRow = el("div", "insp-row");
    colorRow.appendChild(
      colorField(editor, node.textColor, (value) =>
        updateSelected(editor, (target) => {
          target.textColor = value;
        }),
      ),
    );
    textSection.appendChild(colorRow);
    const alignSeg = el("div", "seg");
    for (const option of ["left", "center", "right"] as const) {
      const button = el("button", option === node.align ? "active" : "") as HTMLButtonElement;
      button.type = "button";
      button.textContent = option;
      button.addEventListener("click", () =>
        updateSelected(editor, (target) => {
          target.align = option;
        }),
      );
      alignSeg.appendChild(button);
    }
    textSection.appendChild(alignSeg);
    textSection.appendChild(
      textField(
        "Font",
        node.fontFamily ?? "",
        (value) =>
          updateSelected(editor, (target) => {
            const family = value.trim();
            if (family) target.fontFamily = family;
            else delete target.fontFamily;
          }),
        "Inter, sans-serif",
      ),
    );
    const typographyRow = el("div", "insp-row");
    typographyRow.append(
      stepInput(
        numberField("Line height", node.lineHeight ?? 1.3, (value) =>
          updateSelected(editor, (target) => {
            if (!(value > 0)) return;
            if (value === 1.3) delete target.lineHeight;
            else target.lineHeight = value;
          }),
        ),
        "0.1",
      ),
      numberField("Letter spacing", node.letterSpacing ?? 0, (value) =>
        updateSelected(editor, (target) => {
          if (value === 0) delete target.letterSpacing;
          else target.letterSpacing = value;
        }),
      ),
    );
    textSection.appendChild(typographyRow);

    const syncRunText = (target: DesignNode): void => {
      if (target.runs && target.runs.length > 0) target.text = target.runs.map((run) => run.text).join("");
    };
    if (node.runs && node.runs.length > 0) {
      const runsBox = el("div", "runs-editor");
      node.runs.forEach((run, index) => {
        const row = el("div", "run-row");
        const textInput = document.createElement("input");
        textInput.type = "text";
        textInput.value = run.text;
        textInput.setAttribute("aria-label", "Run text");
        textInput.addEventListener("change", () =>
          updateSelected(editor, (target) => {
            if (!target.runs?.[index]) return;
            target.runs[index].text = textInput.value;
            syncRunText(target);
          }),
        );
        const boldLabel = el("label", "run-bold");
        boldLabel.title = "Bold";
        const boldInput = document.createElement("input");
        boldInput.type = "checkbox";
        boldInput.checked = run.bold === true;
        boldInput.setAttribute("aria-label", "Bold run");
        boldInput.addEventListener("change", () =>
          updateSelected(editor, (target) => {
            const entry = target.runs?.[index];
            if (!entry) return;
            if (boldInput.checked) entry.bold = true;
            else delete entry.bold;
          }),
        );
        boldLabel.append(boldInput, document.createTextNode("B"));
        const runColor = document.createElement("input");
        runColor.type = "color";
        runColor.className = "run-color";
        runColor.value = hexOr(resolveColor(editor.doc, run.color ?? node.textColor), "#000000");
        runColor.title = "Run color";
        runColor.setAttribute("aria-label", "Run color");
        runColor.addEventListener("input", () =>
          updateSelected(editor, (target) => {
            if (target.runs?.[index]) target.runs[index].color = runColor.value;
          }),
        );
        const linkInput = document.createElement("input");
        linkInput.type = "text";
        linkInput.placeholder = "Link";
        linkInput.value = run.link ?? "";
        linkInput.title = "Screen or URL the run links to";
        linkInput.setAttribute("aria-label", "Run link");
        linkInput.addEventListener("change", () =>
          updateSelected(editor, (target) => {
            const entry = target.runs?.[index];
            if (!entry) return;
            const link = linkInput.value.trim();
            if (link) entry.link = link;
            else delete entry.link;
          }),
        );
        const remove = ghostButton("×", "Remove run", () =>
          updateSelected(editor, (target) => {
            if (!target.runs?.[index]) return;
            target.runs.splice(index, 1);
            if (target.runs.length === 0) {
              target.text = "";
              delete target.runs;
            } else syncRunText(target);
          }),
        );
        row.append(textInput, boldLabel, runColor, linkInput, remove);
        runsBox.appendChild(row);
      });
      const runActions = el("div", "insp-row");
      runActions.append(
        ghostButton("Add run", "Add another run", () =>
          updateSelected(editor, (target) => {
            target.runs ??= [];
            target.runs.push({ text: "Text" });
            syncRunText(target);
          }),
        ),
        ghostButton("Clear rich text", "Go back to one plain text", () =>
          updateSelected(editor, (target) => {
            delete target.runs;
          }),
        ),
      );
      runsBox.appendChild(runActions);
      textSection.appendChild(runsBox);
    } else {
      textSection.appendChild(
        ghostButton("Make rich text", "Style parts of this text differently", () =>
          updateSelected(editor, (target) => {
            target.runs = [{ text: target.text }];
          }),
        ),
      );
    }
  }

  if (node.type === "frame") {
    const layoutSection = section(container, "Layout");
    const seg = el("div", "seg");
    for (const [value, label] of [
      ["none", "Free"],
      ["row", "Row"],
      ["column", "Column"],
    ] as const) {
      const active = value === "none" ? !node.stack : node.stack?.dir === value;
      const button = el("button", active ? "active" : "") as HTMLButtonElement;
      button.type = "button";
      button.textContent = label;
      button.addEventListener("click", () => {
        editor.update((doc) => {
          const target = findNode(doc.root, node.id);
          if (!target) return;
          if (value === "none") {
            target.stack = null;
            return;
          }
          const previous = target.stack;
          target.stack = {
            ...(previous ?? { gap: 12, pad: 16 }),
            dir: value,
            gap: previous?.gap ?? 12,
            pad: previous?.pad ?? 16,
            ...(value === "column" ? { wrap: undefined } : {}),
          };
          if (target.stack && value === "column") delete target.stack.wrap;
        });
      });
      seg.appendChild(button);
    }
    layoutSection.appendChild(seg);
    if (node.stack) {
      const stackRow = el("div", "insp-row");
      stackRow.append(
        numberField("Gap", node.stack.gap, (value) =>
          updateSelected(editor, (target) => {
            if (target.stack) target.stack.gap = Math.max(0, value);
          }),
        ),
        numberField("Pad", node.stack.pad, (value) =>
          updateSelected(editor, (target) => {
            if (target.stack) target.stack.pad = Math.max(0, value);
          }),
        ),
      );
      layoutSection.appendChild(stackRow);
      const settingPad = (side: "padTop" | "padRight" | "padBottom" | "padLeft", value: number): void =>
        updateSelected(editor, (target) => {
          if (!target.stack) return;
          const next = Math.max(0, value);
          if (next === target.stack.pad) delete target.stack[side];
          else target.stack[side] = next;
        });
      const padRow = el("div", "insp-row");
      padRow.append(
        numberField("Pad top", node.stack.padTop ?? node.stack.pad, (value) => settingPad("padTop", value)),
        numberField("Pad right", node.stack.padRight ?? node.stack.pad, (value) => settingPad("padRight", value)),
      );
      const padRow2 = el("div", "insp-row");
      padRow2.append(
        numberField("Pad bottom", node.stack.padBottom ?? node.stack.pad, (value) => settingPad("padBottom", value)),
        numberField("Pad left", node.stack.padLeft ?? node.stack.pad, (value) => settingPad("padLeft", value)),
      );
      layoutSection.append(padRow, padRow2);
      const alignmentRow = el("div", "insp-row");
      alignmentRow.append(
        labeledSelect(
          "Align",
          [
            ["start", "Start"],
            ["center", "Center"],
            ["end", "End"],
            ["stretch", "Stretch"],
          ],
          node.stack.align ?? "start",
          (value) =>
            updateSelected(editor, (target) => {
              if (!target.stack) return;
              if (value === "start") delete target.stack.align;
              else target.stack.align = value as StackAlign;
            }),
        ),
        labeledSelect(
          "Justify",
          [
            ["start", "Start"],
            ["center", "Center"],
            ["end", "End"],
            ["between", "Space between"],
          ],
          node.stack.justify ?? "start",
          (value) =>
            updateSelected(editor, (target) => {
              if (!target.stack) return;
              if (value === "start") delete target.stack.justify;
              else target.stack.justify = value as StackJustify;
            }),
        ),
      );
      layoutSection.appendChild(alignmentRow);
      if (node.stack.dir === "row") {
        layoutSection.appendChild(
          checkboxField("Wrap to the next line", node.stack.wrap === true, (value) =>
            updateSelected(editor, (target) => {
              if (!target.stack) return;
              if (value) target.stack.wrap = true;
              else delete target.stack.wrap;
            }),
          ),
        );
      }
    }
    layoutSection.appendChild(
      checkboxField("Clip content", clipsContent(node), (value) =>
        updateSelected(editor, (target) => {
          if (value === (target.type === "frame")) delete target.clip;
          else target.clip = value;
        }),
      ),
    );
  }

  renderComponentInspector(editor, container, node, copy);
  renderSlotInspector(editor, container, node, ancestors);
  if (node.type === "icon") renderIconInspector(editor, container, node);
  if (node.type === "image") renderImageInspector(editor, container, node);
  renderSizingInspector(editor, container, node);
  renderResponsiveInspector(editor, container, node, framework, parent);
  renderScreenInspector(editor, container, node);
  renderLinkInspector(editor, container, node);
  let inheritedSchema = editor.doc.jsonforms?.dataSchema;
  for (let index = ancestors.length - 1; index >= 0; index -= 1) {
    if (ancestors[index].formSchema !== undefined) inheritedSchema = ancestors[index].formSchema;
  }
  renderJsonFormsInspector(editor, container, node, node.formSchema ?? inheritedSchema, editor.doc.jsonforms?.messages);

  const actions = el("div", "insp-actions");
  const duplicate = el("button", "ghost-btn") as HTMLButtonElement;
  duplicate.textContent = "Duplicate";
  duplicate.addEventListener("click", () => duplicateSelection(editor));
  const del = el("button", "ghost-btn") as HTMLButtonElement;
  del.textContent = "Delete";
  del.addEventListener("click", () => deleteSelection(editor));
  actions.append(duplicate, del);
  const componentBlocked = entry
    ? (entry.parentId === null && node.type === "frame") || copy !== null || Boolean(node.master)
    : componentObstacle(editor.doc, node.id) !== null;
  if (!componentBlocked) {
    const component = el("button", "ghost-btn") as HTMLButtonElement;
    component.textContent = "Create component";
    component.addEventListener("click", () => createComponent(editor));
    actions.append(component);
  }
  container.appendChild(actions);
}

// ---------------------------------------------------------------- comments

export function renderComments(editor: Editor, container: HTMLElement): void {
  const revisionKey = String(editor.docRevision);
  if (panelKeys.get(container) === revisionKey && panelOwners.get(container) === editor) return;
  const comments = editor.comments;
  const contentKey = `comments:${editor.readOnly ? 1 : 0}:${JSON.stringify(comments)}`;
  panelKeys.set(container, revisionKey);
  panelOwners.set(container, editor);
  if (contentCached(container, editor, contentKey)) return;
  rememberContent(container, editor, contentKey);
  container.replaceChildren();
  const head = el("div", "comments-head");
  const title = el("span");
  title.textContent = `Comments${comments.length > 0 ? ` · ${comments.length}` : ""}`;
  head.appendChild(title);
  container.appendChild(head);

  if (comments.length === 0) {
    const empty = el("div", "empty-note");
    empty.textContent = editor.readOnly ? "No comments on this design." : "No comments. Pick the comment tool (C) and click the canvas.";
    container.appendChild(empty);
    return;
  }

  comments.forEach((pin, index) => {
    const item = el("div", `comment-item${pin.resolved ? " resolved" : ""}`);
    item.dataset.commentId = pin.id;
    const meta = el("div", "comment-meta");
    const author = el("span");
    author.textContent = `#${index + 1} · ${pin.author}`;
    const pos = el("span");
    pos.textContent = `${Math.round(pin.x)}, ${Math.round(pin.y)}`;
    meta.append(author, pos);

    const body = el("div", "comment-body");
    // The Markdown renderer escapes all text and builds diagrams from
    // escaped labels, so this HTML is generated, never user markup.
    body.innerHTML = renderMarkdown(pin.text, { mermaid: renderMermaid });

    const actions = el("div", "comment-actions");
    const resolve = el("button", "resolve-btn") as HTMLButtonElement;
    resolve.type = "button";
    resolve.textContent = pin.resolved ? "Reopen" : "Resolve";
    resolve.addEventListener("click", () => {
      editor.update((doc) => {
        const target = doc.comments?.find((comment) => comment.id === pin.id);
        if (target) target.resolved = !target.resolved;
      });
    });
    const remove = el("button", "resolve-btn danger") as HTMLButtonElement;
    remove.type = "button";
    remove.textContent = "Delete";
    remove.addEventListener("click", () => {
      editor.update((doc) => {
        if (!doc.comments) return;
        const at = doc.comments.findIndex((comment) => comment.id === pin.id);
        if (at >= 0) doc.comments.splice(at, 1);
      });
    });
    if (editor.readOnly) item.append(meta, body);
    else {
      actions.append(resolve, remove);
      item.append(meta, body, actions);
    }
    container.appendChild(item);
  });
}

// ---------------------------------------------------------------- overview

const overviewHandlers = new WeakMap<HTMLElement, (id: string) => void>();
const overviewBound = new WeakSet<HTMLElement>();

interface JumpChipElement extends HTMLButtonElement {
  jumpId?: string;
}

function usageChip(label: string, title: string, nodeId: string, property?: string): HTMLButtonElement {
  const chip = el("button", "usage-chip") as JumpChipElement;
  chip.type = "button";
  chip.title = title;
  chip.textContent = label;
  chip.jumpId = nodeId;
  if (property) {
    const prop = el("span", "usage-prop");
    prop.textContent = property;
    chip.appendChild(prop);
  }
  return chip;
}

/** Where every color, component and element is used, as screen/module paths. */
export function renderOverview(editor: Editor, container: HTMLElement, summary: HTMLElement, onJump: (id: string) => void): void {
  overviewHandlers.set(container, onJump);
  if (!overviewBound.has(container)) {
    overviewBound.add(container);
    container.addEventListener("click", (event) => {
      const chip = (event.target as HTMLElement | null)?.closest<JumpChipElement>(".usage-chip");
      if (chip?.jumpId) overviewHandlers.get(container)?.(chip.jumpId);
    });
  }
  const revisionKey = String(editor.docRevision);
  if (panelKeys.get(container) === revisionKey && panelOwners.get(container) === editor) return;
  const report = usageReport(editor.doc);
  const contentKey = `overview:${JSON.stringify(report)}`;
  panelKeys.set(container, revisionKey);
  panelOwners.set(container, editor);
  const elementCount = report.elements.reduce((total, group) => total + group.usages.length, 0);
  summary.textContent = `${editor.doc.root.length} screens, ${report.colors.length} colors, ${report.components.length} components, ${elementCount} elements`;
  if (contentCached(container, editor, contentKey)) return;
  rememberContent(container, editor, contentKey);
  container.replaceChildren();

  const columns = el("div", "overview-columns");

  // Colors: screen heading, then the layers using it.
  const colors = el("section", "overview-section");
  const colorHead = el("div", "overview-head");
  colorHead.textContent = "Colors";
  colors.appendChild(colorHead);
  const colorGroups = report.colors;
  if (colorGroups.length === 0) {
    const empty = el("div", "empty-note");
    empty.textContent = "No colors in use.";
    colors.appendChild(empty);
  }
  for (const group of colorGroups) {
    const row = el("div", "overview-group");
    const head = el("div", "overview-group-head");
    const swatch = el("span", "overview-swatch");
    swatch.style.background = group.resolved;
    const label = el("span", "overview-label");
    label.textContent = group.value;
    const meta = el("span", "overview-meta");
    meta.textContent = group.value.startsWith("@") ? group.resolved : `${group.usages.length} ${group.usages.length === 1 ? "use" : "uses"}`;
    head.append(swatch, label, meta);
    row.appendChild(head);

    const list = el("div", "usage-list");
    let lastScreen: string | null = null;
    for (const usage of group.usages) {
      if (usage.screen !== lastScreen) {
        lastScreen = usage.screen;
        const screen = el("div", "usage-screen");
        screen.textContent = usage.screen;
        list.appendChild(screen);
      }
      const rest = usage.path.slice(1);
      const labelText = rest.length > 0 ? rest.join(" › ") : "frame";
      list.appendChild(usageChip(labelText, usage.path.join(" / "), usage.nodeId, usage.property));
    }
    row.appendChild(list);
    colors.appendChild(row);
  }
  columns.appendChild(colors);

  // Components: MUI controls and named module frames, with where each is used.
  const components = el("section", "overview-section");
  const componentHead = el("div", "overview-head");
  componentHead.textContent = "Components";
  components.appendChild(componentHead);
  const componentGroups = report.components;
  if (componentGroups.length === 0) {
    const empty = el("div", "empty-note");
    empty.textContent = "No components yet - controls and nested frames show up here.";
    components.appendChild(empty);
  }
  for (const group of componentGroups) {
    const row = el("div", "overview-group");
    const head = el("div", "overview-group-head");
    if (group.kind === "mui") {
      const badge = el("span", "overview-badge");
      badge.textContent = "MUI";
      head.appendChild(badge);
    } else {
      const marker = el("span", "layer-icon");
      marker.appendChild(el("span", "shape shape-frame"));
      head.appendChild(marker);
    }
    const label = el("span", "overview-label");
    label.textContent = group.name;
    const meta = el("span", "overview-meta");
    meta.textContent = `${group.usages.length} ${group.usages.length === 1 ? "use" : "uses"}`;
    head.append(label, meta);
    row.appendChild(head);

    const list = el("div", "usage-list");
    for (const usage of group.usages) {
      const where = usage.path.slice(0, -1);
      list.appendChild(usageChip(where.length > 0 ? where.join(" › ") : "screen", usage.path.join(" / "), usage.nodeId));
    }
    row.appendChild(list);
    components.appendChild(row);
  }
  columns.appendChild(components);

  // Elements: text grouped by its glyph, shapes by their name.
  const elements = el("section", "overview-section");
  const elementHead = el("div", "overview-head");
  elementHead.textContent = "Elements";
  elements.appendChild(elementHead);
  const elementGroups = report.elements;
  if (elementGroups.length === 0) {
    const empty = el("div", "empty-note");
    empty.textContent = "No elements yet.";
    elements.appendChild(empty);
  }
  for (const group of elementGroups) {
    const row = el("div", "overview-group");
    const head = el("div", "overview-group-head");
    const icon = el("span", "layer-icon");
    const shape = el("span", `shape shape-${group.type}`);
    if (group.type === "text") shape.textContent = "T";
    if (group.type === "icon") shape.textContent = "✦";
    icon.appendChild(shape);
    const label = el("span", "overview-label");
    label.textContent = group.label || group.type;
    const meta = el("span", "overview-meta");
    meta.textContent = `${group.usages.length} ${group.usages.length === 1 ? "use" : "uses"}`;
    head.append(icon, label, meta);
    row.appendChild(head);

    const list = el("div", "usage-list");
    for (const usage of group.usages) {
      const parents = usage.path.slice(0, -1);
      list.appendChild(usageChip(parents.length > 0 ? parents.join(" › ") : "Canvas", usage.path.join(" / "), usage.nodeId));
    }
    row.appendChild(list);
    elements.appendChild(row);
  }
  columns.appendChild(elements);

  container.appendChild(columns);
}

// ---------------------------------------------------------------- screens

const SVG_NS = "http://www.w3.org/2000/svg";

function svgEl(tag: string, attrs: Record<string, string> = {}): SVGElement {
  const element = document.createElementNS(SVG_NS, tag) as SVGElement;
  for (const [name, value] of Object.entries(attrs)) element.setAttribute(name, value);
  return element;
}

function connectionRow(arrow: string, target: string, detail: string, onJump: () => void): HTMLButtonElement {
  const row = el("button", "screen-link") as HTMLButtonElement;
  row.type = "button";
  const dir = el("span", "screen-link-dir");
  dir.textContent = arrow;
  const label = el("span", "screen-link-target");
  label.textContent = target;
  const sub = el("span", "screen-link-detail");
  sub.textContent = detail;
  row.append(dir, label, sub);
  row.addEventListener("click", onJump);
  return row;
}

/** A name field with a submit button; `onAdd` returns an error to show, or null. */
function addForm(className: string, placeholder: string, buttonLabel: string, onAdd: (name: string) => string | null): HTMLFormElement {
  const form = el("form", `add-form ${className}`) as HTMLFormElement;
  const input = document.createElement("input");
  input.placeholder = placeholder;
  input.setAttribute("aria-label", placeholder);
  input.addEventListener("input", () => input.setCustomValidity(""));
  const button = el("button", "ghost-btn") as HTMLButtonElement;
  button.type = "submit";
  button.textContent = buttonLabel;
  form.append(input, button);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const error = onAdd(input.value.trim());
    if (!error) return;
    input.setCustomValidity(error);
    input.reportValidity();
  });
  return form;
}

const screenCallbacks = new WeakMap<
  HTMLElement,
  {
    onJump: (id: string) => void;
    onCopy: (text: string, label: string) => void;
    onExportImage: (frames: Array<{ frameId: string; title?: string }>, name: string) => void;
  }
>();

/** The app's screens: flow graph, states per screen, connections and issues. */
export function renderScreens(
  editor: Editor,
  container: HTMLElement,
  summary: HTMLElement,
  onJump: (id: string) => void,
  onCopy: (text: string, label: string) => void,
  onExportImage: (frames: Array<{ frameId: string; title?: string }>, name: string) => void,
): void {
  screenCallbacks.set(container, { onJump, onCopy, onExportImage });
  const revisionKey = String(editor.docRevision);
  if (panelKeys.get(container) === revisionKey && panelOwners.get(container) === editor) return;
  const report = editorFlow(editor);
  const contentKey = `screens:${JSON.stringify(report)}`;
  panelKeys.set(container, revisionKey);
  panelOwners.set(container, editor);
  const jump = (id: string): void => screenCallbacks.get(container)?.onJump(id);
  const copy = (text: string, label: string): void => screenCallbacks.get(container)?.onCopy(text, label);
  const exportFrames = (frames: Array<{ frameId: string; title?: string }>, name: string): void => screenCallbacks.get(container)?.onExportImage(frames, name);
  const counts = flowSummary(report);
  summary.textContent = `${counts.screens} screens · ${counts.states} states · ${counts.edges} links · ${counts.issues} issues`;
  if (contentCached(container, editor, contentKey)) return;
  rememberContent(container, editor, contentKey);
  container.replaceChildren();

  const actions = el("div", "screens-actions");
  actions.appendChild(
    addForm("add-screen", "New screen name", "Add screen", (name) => {
      if (report.screens.some((screen) => screen.id === name)) return `There is already a screen "${name}"`;
      let created = "";
      editor.update((doc) => {
        created = addScreen(doc, name)?.id ?? "";
      });
      editor.select([created]);
      // The panel was rebuilt; keep typing in its new field.
      container.querySelector<HTMLInputElement>(".add-screen input")?.focus();
      return null;
    }),
  );
  container.appendChild(actions);

  if (report.screens.length === 0) {
    const empty = el("div", "empty-note");
    empty.textContent = "No screens yet. Every root frame is a screen - add one here or draw a frame on the canvas.";
    container.appendChild(empty);
    return;
  }

  const copyMermaid = el("button", "ghost-btn") as HTMLButtonElement;
  copyMermaid.type = "button";
  copyMermaid.textContent = "Copy Mermaid";
  copyMermaid.addEventListener("click", () => copy(flowToMermaid(report), "Mermaid"));
  const copyJson = el("button", "ghost-btn") as HTMLButtonElement;
  copyJson.type = "button";
  copyJson.textContent = "Copy JSON";
  copyJson.addEventListener("click", () => copy(`${JSON.stringify(flowToJson(report), null, 2)}\n`, "flow JSON"));
  actions.append(copyMermaid, copyJson);

  // Flow graph: screens as boxes, links as labelled arrows.
  const graph = layoutFlow(report);
  const svg = svgEl("svg", {
    class: "flow-graph",
    viewBox: `0 0 ${graph.width} ${graph.height}`,
    width: String(graph.width),
    height: String(graph.height),
    role: "img",
    "aria-label": "Screen flow",
  });
  const defs = svgEl("defs");
  const marker = svgEl("marker", {
    id: "flow-arrow",
    viewBox: "0 0 10 10",
    refX: "9",
    refY: "5",
    markerWidth: "6",
    markerHeight: "6",
    orient: "auto-start-reverse",
  });
  marker.appendChild(svgEl("path", { d: "M 0 0 L 10 5 L 0 10 z", class: "flow-arrow-head" }));
  defs.appendChild(marker);
  svg.appendChild(defs);

  for (const edge of graph.edges) {
    const path = svgEl("path", { d: edge.d, class: "flow-edge", "marker-end": "url(#flow-arrow)" });
    path.addEventListener("click", () => jump(edge.edge.nodeId));
    svg.appendChild(path);
    const label = svgEl("text", { x: String(edge.labelX), y: String(edge.labelY), class: "flow-edge-label", "text-anchor": "middle" });
    label.textContent = `${edge.edge.nodeName}${edge.edge.toState ? ` → ${edge.edge.toState}` : ""}`;
    label.addEventListener("click", () => jump(edge.edge.nodeId));
    svg.appendChild(label);
  }

  for (const box of graph.nodes) {
    const group = svgEl("g", {
      class: `flow-node${box.screen.start ? " start" : ""}`,
      transform: `translate(${box.x}, ${box.y})`,
      tabindex: "0",
      role: "button",
      "aria-label": `Screen ${box.screen.id}`,
    });
    const jumpBox = (): void => jump(box.screen.frames[0]);
    group.addEventListener("click", jumpBox);
    group.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        jumpBox();
      }
    });
    group.appendChild(svgEl("rect", { width: String(box.w), height: String(box.h), rx: "10", class: "flow-node-box" }));
    const title = svgEl("text", { x: "12", y: "22", class: "flow-node-title" });
    title.textContent = `${box.screen.start ? "▶ " : ""}${box.screen.id}`;
    const states = svgEl("text", { x: "12", y: "40", class: "flow-node-states" });
    states.textContent = box.screen.states.map((state) => state.name).join(" · ");
    group.append(title, states);
    svg.appendChild(group);
  }

  const graphWrap = el("div", "flow-graph-wrap");
  graphWrap.appendChild(svg);
  container.appendChild(graphWrap);

  const hint = el("div", "flow-hint");
  hint.textContent = "Select a layer and press L to link it to a screen; double-click a linked layer to follow it.";
  container.appendChild(hint);

  // One card per screen: states, connections out and in.
  const cards = el("div", "screen-cards");
  for (const screen of report.screens) {
    const card = el("div", "screen-card");
    const head = el("div", "screen-card-head");
    const title = el("button", "screen-title") as HTMLButtonElement;
    title.type = "button";
    title.textContent = `${screen.start ? "▶ " : ""}${screen.id}`;
    title.addEventListener("click", () => jump(screen.frames[0]));
    const meta = el("span", "overview-meta");
    meta.textContent = `${screen.states.length} ${screen.states.length === 1 ? "state" : "states"} · ${screen.outgoing.length} out · ${screen.incoming.length} in`;
    const exportAll = el("button", "ghost-btn screen-export") as HTMLButtonElement;
    exportAll.type = "button";
    exportAll.textContent = "Export image";
    exportAll.title = "Export every state side by side as one PNG";
    exportAll.addEventListener("click", () =>
      exportFrames(
        screen.states.flatMap((state) =>
          state.frameIds.map((frameId, index) => ({
            frameId,
            title: screen.states.length > 1 || state.frameIds.length > 1 ? (state.frameIds.length > 1 ? `${state.name} ${index + 1}` : state.name) : undefined,
          })),
        ),
        screen.id,
      ),
    );
    head.append(title, meta, exportAll);
    card.appendChild(head);

    const states = el("div", "screen-states");
    for (const state of screen.states) {
      const row = el("span", "state-row");
      const chip = el("button", `state-chip${state.name === "default" ? " default" : ""}`) as HTMLButtonElement;
      chip.type = "button";
      chip.textContent = `${state.name}${state.frameIds.length > 1 ? ` ×${state.frameIds.length}` : ""}`;
      chip.title = `Show ${screen.id} · ${state.name}`;
      chip.addEventListener("click", () => jump(state.frameIds[0]));
      const exportState = el("button", "state-export") as HTMLButtonElement;
      exportState.type = "button";
      exportState.textContent = "PNG";
      exportState.title = `Export ${screen.id} · ${state.name} as an image`;
      exportState.setAttribute("aria-label", `Export ${screen.id} ${state.name} as an image`);
      exportState.addEventListener("click", () =>
        exportFrames(
          state.frameIds.map((frameId, index) => ({
            frameId,
            title: screen.states.length > 1 || state.frameIds.length > 1 ? (state.frameIds.length > 1 ? `${state.name} ${index + 1}` : state.name) : undefined,
          })),
          `${screen.id} ${state.name}`,
        ),
      );
      row.append(chip, exportState);
      states.appendChild(row);
    }
    states.appendChild(
      addForm("add-state", "New state", "Add state", (state) => {
        if (!state) return "Name the state, e.g. error or loading";
        if (screen.states.some((entry) => entry.name === state)) return `${screen.id} already has a state "${state}"`;
        let created = "";
        editor.update((doc) => {
          created = addScreenState(doc, screen.frames[0], state)?.id ?? "";
        });
        editor.select([created]);
        return null;
      }),
    );
    card.appendChild(states);

    const links = el("div", "screen-links");
    for (const edge of screen.outgoing) {
      links.appendChild(connectionRow("→", `${edge.to}${edge.toState ? ` · ${edge.toState}` : ""}`, edge.nodeName, () => jump(edge.nodeId)));
    }
    for (const edge of screen.incoming) {
      links.appendChild(connectionRow("←", edge.from, edge.nodeName, () => jump(edge.nodeId)));
    }
    if (screen.outgoing.length === 0 && screen.incoming.length === 0) {
      const none = el("div", "screen-none");
      none.textContent = "No connections";
      links.appendChild(none);
    }
    card.appendChild(links);
    cards.appendChild(card);
  }
  container.appendChild(cards);

  if (report.issues.length > 0) {
    const issues = el("section", "flow-issues");
    const head = el("div", "overview-head");
    head.textContent = "Issues";
    issues.appendChild(head);
    for (const issue of report.issues) {
      const row = el("button", `flow-issue ${issue.severity}`) as HTMLButtonElement;
      row.type = "button";
      const badge = el("span", "jf-severity");
      badge.textContent = issue.severity;
      const message = el("span", "flow-issue-text");
      message.textContent = issue.message;
      row.append(badge, message);
      if (issue.nodeId) {
        const nodeId = issue.nodeId;
        row.addEventListener("click", () => jump(nodeId));
      } else {
        row.disabled = true;
      }
      issues.appendChild(row);
    }
    container.appendChild(issues);
  }
}
