// Side panels: layers tree, design tokens, inspector and comments list.
// Every function rebuilds its container from the editor state; main.ts skips
// a panel while it contains the focused element so typing never gets lost.

import type { Editor } from "./state.ts";
import type { DesignNode, IconRef, JsonFormsElement, ResizeRule } from "./model.ts";
import { DEVICES, findNode, findParent, IMAGE_URL, imageOf, RESIZE_X, RESIZE_Y, resolveColor, walkNodes } from "./model.ts";
import { boundsOf, computeLayout, type LayoutEntry } from "./layout.ts";
import { centeringParent, centerInParent } from "./snap.ts";
import { distributeLayers } from "./structure.ts";
import { componentOf, componentLabel, componentsFor, frameworkLabel, supportsComponent, type Framework } from "./components.ts";
import { horizontalRule, verticalRule } from "./viewport.ts";
import type { CheckFinding, CheckKind } from "./checks.ts";
import type { ListedLayer } from "./layer-drop.ts";
import { componentObstacle, mastersOf } from "./instances.ts";
import { countOverrides, createComponent, detachCopy, dissolveComponent, resetCopy, selectedCopy } from "./component-view.ts";
import { deleteSelection, duplicateSelection, groupSelection } from "./interaction.ts";
import { colorUsage, componentUsage, elementUsage, usageSummary } from "./overview.ts";
import { addScreen, addScreenState, flowSummary, flowToJson, flowToMermaid, layoutFlow, readFlow } from "./flow.ts";
import { iconLabel, icons, isMuiVariant, MUI_VARIANTS, MUI_VARIANT_LABELS } from "./icons.ts";
import { renderMarkdown } from "./markdown.ts";
import { renderMermaid } from "./mermaid.ts";
import {
  controlInfo,
  createElementNode,
  formContext,
  isLayoutElement,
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

function stale(container: HTMLElement, key: string): boolean {
  if (panelKeys.get(container) === key) return false;
  panelKeys.set(container, key);
  return true;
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
  return ids.filter((id) => depths.has(id)).map((id, index, all) => ({ id, depth: depths.get(id)!, isOpen: index + 1 < all.length && depths.get(all[index + 1])! > depths.get(id)! }));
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
  const height = container.clientHeight > 0 ? container.clientHeight : (typeof window !== "undefined" && window.innerHeight > 0 ? Math.min(LAYER_DEFAULT_HEIGHT, window.innerHeight) : LAYER_DEFAULT_HEIGHT);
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
  if (!stale(container, String(editor.docRevision))) return;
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

function numberField(label: string, value: number, onCommit: (value: number) => void, suffix = ""): HTMLElement {
  const wrap = el("label", "field");
  const span = el("span");
  span.textContent = label;
  const input = document.createElement("input");
  input.type = "number";
  input.value = String(Math.round(value * 100) / 100);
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

function colorField(editor: Editor, rawValue: string, onChange: (value: string) => void): HTMLElement {
  const wrap = el("label", "field");
  const swatch = document.createElement("input");
  swatch.type = "color";
  swatch.value = hexOr(resolveColor(editor.doc, rawValue), "#000000");
  swatch.setAttribute("aria-label", "Color");
  swatch.addEventListener("input", () => onChange(swatch.value));
  const text = document.createElement("input");
  text.value = rawValue;
  text.spellcheck = false;
  text.addEventListener("change", () => onChange(text.value.trim()));
  wrap.append(swatch, text);
  return wrap;
}

function selectField(options: Array<[string, string]>, value: string, onChange: (value: string) => void): HTMLElement {
  const wrap = el("label", "field");
  const select = document.createElement("select");
  for (const [optionValue, label] of options) {
    const option = document.createElement("option");
    option.value = optionValue;
    option.textContent = label;
    if (optionValue === value) option.selected = true;
    select.appendChild(option);
  }
  select.addEventListener("change", () => onChange(select.value));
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
  const entries = editor.selectedIds().map((id) => layout.get(id)).filter((entry): entry is LayoutEntry => entry !== undefined);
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
function renderResponsiveInspector(editor: Editor, container: HTMLElement, node: DesignNode, framework: Framework): void {
  const parent = findParent(editor.doc.root, node.id);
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
    for (const [axis, rules, label] of [["x", RESIZE_X, "Horizontal"], ["y", RESIZE_Y, "Vertical"]] as const) {
      const field = selectField([["", auto[axis]], ...rules.map((rule) => [rule, rule[0].toUpperCase() + rule.slice(1)] as [string, string])], node.resize?.[axis] ?? "", (value) => setRule(axis, value));
      field.title = `${label}: what the layer does when its parent gets another size`;
      field.querySelector("select")!.setAttribute("aria-label", `${label} resizing`);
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

  const recognized = componentOf({ ...node, component: undefined }, parent === null);
  const frameworkName = frameworkLabel(framework);
  const autoLabel = recognized === null ? "none" : supportsComponent(framework, recognized) ? recognized : `${componentLabel(recognized)} (not in ${frameworkName})`;
  const available = componentsFor(framework).map((spec) => [spec.id, spec.label] as [string, string]);
  const current = node.component && node.component !== "none" && !supportsComponent(framework, node.component) ? [[node.component, `${componentLabel(node.component)} (not in ${frameworkName})`] as [string, string]] : [];
  const component = selectField(
    [["", `Component: auto (${autoLabel})`], ...available, ...current, ["none", "No component"]],
    node.component ?? "",
    (value) =>
      updateSelected(editor, (target) => {
        if (value) target.component = value;
        else delete target.component;
      }),
  );
  component.title = `What the layer is drawn as in the ${frameworkName} framework`;
  component.querySelector("select")!.setAttribute("aria-label", "Component");
  box.appendChild(component);
  if (node.component && node.component !== "none" && !supportsComponent(framework, node.component)) {
    const warning = el("small", "framework-missing");
    warning.textContent = `${frameworkName} does not have a ${componentLabel(node.component).toLowerCase()} - pick a supported component or switch the project framework.`;
    box.appendChild(warning);
  }
}

// ---------------------------------------------------------------- checks

/** The findings of the design checks, grouped by kind; a click jumps to the layer. */
export function renderChecks(editor: Editor, container: HTMLElement, summary: HTMLElement, check: () => CheckFinding[], onJump: (id: string) => void): void {
  if (!stale(container, String(editor.docRevision))) return;
  const findings = check();
  container.replaceChildren();
  const errors = findings.filter((finding) => finding.severity === "error").length;
  summary.textContent = `${errors} ${errors === 1 ? "error" : "errors"}, ${findings.length - errors} ${findings.length - errors === 1 ? "warning" : "warnings"}`;
  if (findings.length === 0) {
    const ok = el("div", "jf-ok");
    ok.textContent = "No findings - contrast, text, sizes, links and viewports look fine.";
    container.appendChild(ok);
    return;
  }
  const kinds = new Map<CheckKind, CheckFinding[]>();
  for (const finding of findings) kinds.set(finding.kind, [...(kinds.get(finding.kind) ?? []), finding]);
  for (const [kind, group] of kinds) {
    const box = el("section", "flow-issues");
    const head = el("div", "overview-head");
    head.textContent = `${kind} · ${group.length}`;
    box.appendChild(head);
    for (const finding of group) {
      const row = el("button", `flow-issue ${finding.severity}`) as HTMLButtonElement;
      row.type = "button";
      const badge = el("span", "jf-severity");
      badge.textContent = finding.severity;
      const message = el("span", "flow-issue-text");
      message.textContent = finding.message;
      row.append(badge, message);
      const { nodeId } = finding;
      if (nodeId) row.addEventListener("click", () => onJump(nodeId));
      else row.disabled = true;
      box.appendChild(row);
    }
    container.appendChild(box);
  }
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
function renderJsonFormsInspector(editor: Editor, container: HTMLElement, node: DesignNode): void {
  const box = section(container, "JSONForms");
  const { dataSchema, messages } = formContext(editor.doc, node.id);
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
      selectField(allowed.map((type) => [type, type] as [string, string]), allowed[0], (value) => {
        editor.update((doc) => {
          const target = findNode(doc.root, node.id);
          if (!target) return;
          target.jsonforms = value === "Control" ? { type: "Control", scope: "" } : { type: value };
          if (value === "Control") refreshControlNode(target, dataSchema, messages);
          else refreshLabelNode(target);
        });
      }),
    );
    box.appendChild(row);
    const note = el("div", "jf-insp-note");
    note.textContent = "Pick an element type to bind this layer.";
    box.appendChild(note);
    return;
  }

  const typeRow = el("div", "insp-row");
  typeRow.appendChild(
    selectField(allowed.map((type) => [type, type] as [string, string]), meta.type, (value) =>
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
      scopeField.querySelector("input")?.setAttribute("list", list.id);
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
  const screens = readFlow(editor.doc).screens;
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
        const known = readFlow(doc).screens.find((screen) => screen.id === value)?.states.some((entry) => entry.name === state);
        selected.link = state && known ? { screen: value, state } : { screen: value };
      }),
    ),
  );

  const targetScreen = screens.find((screen) => screen.id === target);
  const stateOptions: Array<[string, string]> = [["", "any state"], ...(targetScreen?.states.map((state) => [state.name, state.name] as [string, string]) ?? [])];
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

/** Picture of the selected image layer: upload, replace or remove a picture. */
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
    const icon = document.createElement("span");
    icon.className = "insp-image-empty";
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
  const pick = el("button", "ghost-btn") as HTMLButtonElement;
  pick.type = "button";
  pick.textContent = url ? "Replace image…" : "Choose image…";
  pick.addEventListener("click", () => input.click());
  actions.appendChild(pick);
  if (url) {
    const clear = el("button", "ghost-btn") as HTMLButtonElement;
    clear.type = "button";
    clear.textContent = "Remove picture";
    clear.addEventListener("click", () =>
      updateSelected(editor, (target) => {
        delete target.image;
      }),
    );
    actions.appendChild(clear);
  }
  box.append(input, actions, error);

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
        const images = { ...(doc.images ?? {}) };
        const base = file.name.replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "") || "image";
        let name = base;
        for (let index = 2; images[name] !== undefined && images[name] !== value; index += 1) name = `${index}-${base}`;
        images[name] = value;
        doc.images = images;
        target.image = name;
        if (!target.name || target.name === "Image") target.name = base.replace(/\.[^.]+$/, "");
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
  for (const [value, label] of [["mui", "MUI"], ["iconify", "Iconify"]] as const) {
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
      nameField.querySelector("input")?.setAttribute("list", list.id);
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
function renderComponentInspector(editor: Editor, container: HTMLElement, node: DesignNode): void {
  const copy = selectedCopy(editor);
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
  } else {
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
  }
  target.append(note, actions);
}

/** Shows the position and size of a layer while it is dragged, without rebuilding the inspector. */
export function syncInspectorGeometry(editor: Editor, container: HTMLElement): void {
  if (editor.selection.size !== 1) return;
  const node = editor.layout().get(editor.selectedIds()[0])?.node;
  if (!node) return;
  for (const label of ["X", "Y", "W", "H"] as const) {
    const input = container.querySelector<HTMLInputElement>(`[data-geometry="${label}"] input`);
    if (input) input.value = String(node[label.toLowerCase() as "x" | "y" | "w" | "h"]);
  }
}

export function renderInspector(editor: Editor, container: HTMLElement, framework: Framework = "mui"): void {
  if (!stale(container, `${editor.docRevision}:${selectionKey(editor)}:${icons.revision}:${framework}`)) return;
  container.replaceChildren();
  const ids = editor.selectedIds();

  if (ids.length === 0) {
    const empty = el("div", "insp-empty");
    empty.innerHTML =
      "Select a layer on the canvas to edit it.<br /><br />" +
      "<kbd>V</kbd> select &nbsp; <kbd>R</kbd> rectangle &nbsp; <kbd>T</kbd> text<br />" +
      "<kbd>Space</kbd>+drag to pan &nbsp; <kbd>Ctrl</kbd>+scroll to zoom<br />" +
      "<kbd>?</kbd> all shortcuts";
    container.appendChild(empty);
    return;
  }

  if (ids.length > 1) {
    const title = el("div", "insp-title");
    const name = el("span");
    name.textContent = `${ids.length} layers`;
    title.appendChild(name);
    container.appendChild(title);
    const sectionAlign = section(container, "Align");
    const grid = el("div", "insp-row three");
    const modes: Array<["left" | "hcenter" | "right" | "top" | "vcenter" | "bottom", string]> = [
      ["left", "Left"], ["hcenter", "Center"], ["right", "Right"],
      ["top", "Top"], ["vcenter", "Middle"], ["bottom", "Bottom"],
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
      for (const [axis, label] of [["x", "Space ↔"], ["y", "Space ↕"]] as const) {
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

  const node = findNode(editor.doc.root, ids[0]);
  if (!node) return;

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
  row1.append(
    numberField("X", node.x, (value) => updateSelected(editor, (target) => { target.x = value; })),
    numberField("Y", node.y, (value) => updateSelected(editor, (target) => { target.y = value; })),
  );
  const row2 = el("div", "insp-row");
  row2.append(
    numberField("W", node.w, (value) => updateSelected(editor, (target) => { target.w = Math.max(1, value); })),
    numberField("H", node.h, (value) => updateSelected(editor, (target) => { target.h = Math.max(1, value); })),
  );
  for (const field of [...row1.children, ...row2.children] as HTMLElement[]) field.dataset.geometry = field.textContent ?? "";
  geometry.append(row1, row2);
  if (centeringParent(editor.doc, node.id)) {
    const centerRow = el("div", "insp-row");
    for (const [axis, label] of [["x", "Center ↔"], ["y", "Center ↕"]] as const) {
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
    colorField(editor, node.fill, (value) => updateSelected(editor, (target) => { target.fill = value; })),
    numberField("R", node.radius, (value) => updateSelected(editor, (target) => { target.radius = Math.max(0, value); })),
  );
  appearance.append(fillRow);
  const appearanceRow = el("div", "insp-row");
  appearanceRow.append(
    numberField("Opacity", node.opacity, (value) => updateSelected(editor, (target) => { target.opacity = Math.min(1, Math.max(0, value)); })),
  );
  appearance.append(appearanceRow);

  if (node.type === "text") {
    const textSection = section(container, "Text");
    const textRow = el("div", "insp-row");
    textRow.append(
      numberField("Size", node.fontSize, (value) => updateSelected(editor, (target) => { target.fontSize = Math.max(1, value); })),
      numberField("Weight", node.fontWeight, (value) => updateSelected(editor, (target) => { target.fontWeight = Math.min(900, Math.max(100, value)); })),
    );
    textSection.appendChild(textRow);
    const colorRow = el("div", "insp-row");
    colorRow.appendChild(colorField(editor, node.textColor, (value) => updateSelected(editor, (target) => { target.textColor = value; })));
    textSection.appendChild(colorRow);
    const alignSeg = el("div", "seg");
    for (const option of ["left", "center", "right"] as const) {
      const button = el("button", option === node.align ? "active" : "") as HTMLButtonElement;
      button.type = "button";
      button.textContent = option;
      button.addEventListener("click", () => updateSelected(editor, (target) => { target.align = option; }));
      alignSeg.appendChild(button);
    }
    textSection.appendChild(alignSeg);
  }

  if (node.type === "frame") {
    const layoutSection = section(container, "Layout");
    const seg = el("div", "seg");
    for (const [value, label] of [["none", "Free"], ["row", "Row"], ["column", "Column"]] as const) {
      const active = value === "none" ? !node.stack : node.stack?.dir === value;
      const button = el("button", active ? "active" : "") as HTMLButtonElement;
      button.type = "button";
      button.textContent = label;
      button.addEventListener("click", () => {
        editor.update((doc) => {
          const target = findNode(doc.root, node.id);
          if (!target) return;
          target.stack = value === "none" ? null : { dir: value, gap: target.stack?.gap ?? 12, pad: target.stack?.pad ?? 16, ...(value === "row" && target.stack?.wrap ? { wrap: true } : {}) };
        });
      });
      seg.appendChild(button);
    }
    layoutSection.appendChild(seg);
    if (node.stack) {
      const stackRow = el("div", "insp-row");
      stackRow.append(
        numberField("Gap", node.stack.gap, (value) => updateSelected(editor, (target) => { if (target.stack) target.stack.gap = Math.max(0, value); })),
        numberField("Pad", node.stack.pad, (value) => updateSelected(editor, (target) => { if (target.stack) target.stack.pad = Math.max(0, value); })),
      );
      layoutSection.appendChild(stackRow);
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
  }

  renderComponentInspector(editor, container, node);
  if (node.type === "icon") renderIconInspector(editor, container, node);
  if (node.type === "image") renderImageInspector(editor, container, node);
  renderResponsiveInspector(editor, container, node, framework);
  renderScreenInspector(editor, container, node);
  renderLinkInspector(editor, container, node);
  renderJsonFormsInspector(editor, container, node);

  const actions = el("div", "insp-actions");
  const duplicate = el("button", "ghost-btn") as HTMLButtonElement;
  duplicate.textContent = "Duplicate";
  duplicate.addEventListener("click", () => duplicateSelection(editor));
  const del = el("button", "ghost-btn") as HTMLButtonElement;
  del.textContent = "Delete";
  del.addEventListener("click", () => deleteSelection(editor));
  actions.append(duplicate, del);
  if (componentObstacle(editor.doc, node.id) === null) {
    const component = el("button", "ghost-btn") as HTMLButtonElement;
    component.textContent = "Create component";
    component.addEventListener("click", () => createComponent(editor));
    actions.append(component);
  }
  container.appendChild(actions);
}

// ---------------------------------------------------------------- comments

export function renderComments(editor: Editor, container: HTMLElement): void {
  if (!stale(container, String(editor.docRevision))) return;
  container.replaceChildren();
  const comments = editor.comments;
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

function usageChip(label: string, title: string, onJump: () => void, property?: string): HTMLButtonElement {
  const chip = el("button", "usage-chip") as HTMLButtonElement;
  chip.type = "button";
  chip.title = title;
  chip.textContent = label;
  if (property) {
    const prop = el("span", "usage-prop");
    prop.textContent = property;
    chip.appendChild(prop);
  }
  chip.addEventListener("click", onJump);
  return chip;
}

/** Where every color, component and element is used, as screen/module paths. */
export function renderOverview(editor: Editor, container: HTMLElement, summary: HTMLElement, onJump: (id: string) => void): void {
  if (!stale(container, String(editor.docRevision))) return;
  container.replaceChildren();
  const counts = usageSummary(editor.doc);
  summary.textContent = `${counts.screens} screens, ${counts.colors} colors, ${counts.components} components, ${counts.elements} elements`;

  const columns = el("div", "overview-columns");

  // Colors: screen heading, then the layers using it.
  const colors = el("section", "overview-section");
  const colorHead = el("div", "overview-head");
  colorHead.textContent = "Colors";
  colors.appendChild(colorHead);
  const colorGroups = colorUsage(editor.doc);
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
      list.appendChild(usageChip(labelText, usage.path.join(" / "), () => onJump(usage.nodeId), usage.property));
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
  const componentGroups = componentUsage(editor.doc);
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
      list.appendChild(usageChip(where.length > 0 ? where.join(" › ") : "screen", usage.path.join(" / "), () => onJump(usage.nodeId)));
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
  const elementGroups = elementUsage(editor.doc);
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
      list.appendChild(usageChip(parents.length > 0 ? parents.join(" › ") : "Canvas", usage.path.join(" / "), () => onJump(usage.nodeId)));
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

/** The app's screens: flow graph, states per screen, connections and issues. */
export function renderScreens(
  editor: Editor,
  container: HTMLElement,
  summary: HTMLElement,
  onJump: (id: string) => void,
  onCopy: (text: string, label: string) => void,
  onExportImage: (frames: Array<{ frameId: string; title?: string }>, name: string) => void,
): void {
  if (!stale(container, String(editor.docRevision))) return;
  container.replaceChildren();
  const report = readFlow(editor.doc);
  const counts = flowSummary(report);
  summary.textContent = `${counts.screens} screens · ${counts.states} states · ${counts.edges} links · ${counts.issues} issues`;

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
  copyMermaid.addEventListener("click", () => onCopy(flowToMermaid(report), "Mermaid"));
  const copyJson = el("button", "ghost-btn") as HTMLButtonElement;
  copyJson.type = "button";
  copyJson.textContent = "Copy JSON";
  copyJson.addEventListener("click", () => onCopy(`${JSON.stringify(flowToJson(report), null, 2)}\n`, "flow JSON"));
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
  const marker = svgEl("marker", { id: "flow-arrow", viewBox: "0 0 10 10", refX: "9", refY: "5", markerWidth: "6", markerHeight: "6", orient: "auto-start-reverse" });
  marker.appendChild(svgEl("path", { d: "M 0 0 L 10 5 L 0 10 z", class: "flow-arrow-head" }));
  defs.appendChild(marker);
  svg.appendChild(defs);

  for (const edge of graph.edges) {
    const path = svgEl("path", { d: edge.d, class: "flow-edge", "marker-end": "url(#flow-arrow)" });
    path.addEventListener("click", () => onJump(edge.edge.nodeId));
    svg.appendChild(path);
    const label = svgEl("text", { x: String(edge.labelX), y: String(edge.labelY), class: "flow-edge-label", "text-anchor": "middle" });
    label.textContent = `${edge.edge.nodeName}${edge.edge.toState ? ` → ${edge.edge.toState}` : ""}`;
    label.addEventListener("click", () => onJump(edge.edge.nodeId));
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
    const jump = (): void => onJump(box.screen.frames[0]);
    group.addEventListener("click", jump);
    group.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        jump();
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
    title.addEventListener("click", () => onJump(screen.frames[0]));
    const meta = el("span", "overview-meta");
    meta.textContent = `${screen.states.length} ${screen.states.length === 1 ? "state" : "states"} · ${screen.outgoing.length} out · ${screen.incoming.length} in`;
    const exportAll = el("button", "ghost-btn screen-export") as HTMLButtonElement;
    exportAll.type = "button";
    exportAll.textContent = "Export image";
    exportAll.title = "Export every state side by side as one PNG";
    exportAll.addEventListener("click", () =>
      onExportImage(
        screen.states.flatMap((state) =>
          state.frameIds.map((frameId, index) => ({
            frameId,
            title: screen.states.length > 1 || state.frameIds.length > 1
              ? state.frameIds.length > 1 ? `${state.name} ${index + 1}` : state.name
              : undefined,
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
      chip.addEventListener("click", () => onJump(state.frameIds[0]));
      const exportState = el("button", "state-export") as HTMLButtonElement;
      exportState.type = "button";
      exportState.textContent = "PNG";
      exportState.title = `Export ${screen.id} · ${state.name} as an image`;
      exportState.setAttribute("aria-label", `Export ${screen.id} ${state.name} as an image`);
      exportState.addEventListener("click", () =>
        onExportImage(
          state.frameIds.map((frameId, index) => ({
            frameId,
            title: screen.states.length > 1 || state.frameIds.length > 1
              ? state.frameIds.length > 1 ? `${state.name} ${index + 1}` : state.name
              : undefined,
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
      links.appendChild(
        connectionRow("→", `${edge.to}${edge.toState ? ` · ${edge.toState}` : ""}`, edge.nodeName, () => onJump(edge.nodeId)),
      );
    }
    for (const edge of screen.incoming) {
      links.appendChild(connectionRow("←", edge.from, edge.nodeName, () => onJump(edge.nodeId)));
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
        row.addEventListener("click", () => onJump(nodeId));
      } else {
        row.disabled = true;
      }
      issues.appendChild(row);
    }
    container.appendChild(issues);
  }
}
