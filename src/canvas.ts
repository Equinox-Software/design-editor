// DOM renderer for the infinite canvas: draws the document tree in world
// space and the selection/hover/marquee chrome in screen space.
//
// The world tree is reconciled, not rebuilt: every layer keeps its element
// across renders, and only the properties that actually changed are written.
// That makes a render cheap enough to run on every pointer move.

import type { Comment, DesignDoc, DesignNode } from "./model.ts";
import { imageOf, resolveColor, type TextRun } from "./model.ts";
import { clipsContent, type LayoutEntry, type View } from "./layout.ts";
import { controlInfo } from "./jsonforms.ts";
import { linkOf, screenIdOf, screenStateOf } from "./flow.ts";
import { iconKey, icons } from "./icons.ts";
import { componentOf, emphasisOf, type Component } from "./components.ts";
import type { Guide } from "./snap.ts";
import type { DropPlace } from "./structure.ts";
import type { Measurement } from "./measurements.ts";
import type { RulerGuide } from "./model.ts";

export { fitView } from "./layout.ts";
export type { View } from "./layout.ts";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface RenderOptions {
  selection: string[];
  hoverId: string | null;
  marquee: Rect | null;
  /** Text node currently being edited by the user - its DOM is left alone. */
  editingId: string | null;
  /** Frame whose title is being renamed in place - its title DOM is left alone. */
  editingTitleId?: string | null;
  /** Review mode: selection boxes stay, editing handles do not. */
  readOnly?: boolean;
  comments: Comment[];
  showComments: boolean;
  guides?: Guide[];
  measurements?: Measurement[];
  dragReadout?: { x: number; y: number; w: number; h: number } | null;
  rulerGuides?: RulerGuide[];
  /** Image layer whose crop rectangle is being edited on the canvas. */
  cropId?: string | null;
  drop?: DropPlace | null;
  /** Identifies the document content; the layer tree is left alone while it stays the same. */
  revision?: number;
  /** Root layers the step from the previous revision stayed within. */
  changedRoots?: ReadonlySet<string> | null;
}

export interface CanvasRefs {
  viewport: HTMLElement;
  world: HTMLElement;
  overlay: HTMLElement;
}

export function worldToScreen(view: View, x: number, y: number): { x: number; y: number } {
  return { x: x * view.zoom + view.panX, y: y * view.zoom + view.panY };
}

export function screenToWorld(view: View, x: number, y: number): { x: number; y: number } {
  return { x: (x - view.panX) / view.zoom, y: (y - view.panY) / view.zoom };
}

function el(tag: string, className?: string): HTMLElement {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

function applyBoxStyle(style: CSSStyleDeclaration, node: DesignNode, doc: DesignDoc, x: number, y: number, w: number, h: number): void {
  style.left = `${x}px`;
  style.top = `${y}px`;
  style.width = `${w}px`;
  style.height = `${h}px`;
  style.borderRadius = `${node.radius}px`;
  style.opacity = String(node.opacity);
  if (node.type !== "text") {
    const fill = resolveColor(doc, node.fill);
    style.background = fill === "none" ? "transparent" : fill;
  }
  const image = imageOf(doc, node);
  if (image) {
    style.backgroundImage = `url("${image}")`;
    style.backgroundRepeat = "no-repeat";
    if (node.imageCrop) {
      const { x, y, w, h } = node.imageCrop;
      style.backgroundSize = `${100 / Math.max(0.01, w)}% ${100 / Math.max(0.01, h)}%`;
      const px = w >= 1 ? 0 : (x / (1 - w)) * 100;
      const py = h >= 1 ? 0 : (y / (1 - h)) * 100;
      style.backgroundPosition = `${Math.max(0, Math.min(100, px))}% ${Math.max(0, Math.min(100, py))}%`;
    } else {
      const fit = node.imageFit ?? "contain";
      const focus = node.imageFocus ?? { x: 0.5, y: 0.5 };
      style.backgroundSize = fit === "fill" ? "100% 100%" : fit;
      style.backgroundPosition = `${Math.max(0, Math.min(1, focus.x)) * 100}% ${Math.max(0, Math.min(1, focus.y)) * 100}%`;
    }
  }
  const shadows: string[] = [];
  if (node.border) shadows.push(`inset 0 0 0 ${node.border.width}px ${resolveColor(doc, node.border.color)}`);
  if (node.shadow) {
    const { x, y, blur, spread, color } = node.shadow;
    shadows.push(`${x}px ${y}px ${blur}px ${spread}px ${resolveColor(doc, color)}`);
  }
  style.boxShadow = shadows.join(", ");
}

// ------------------------------------------------------------ view state

interface NodeView {
  wrapper: HTMLElement;
  /** Where child layers live: frame content or a plain children layer. */
  content: HTMLElement;
  title: HTMLElement | null;
  text: Text | null;
  /** Text runs currently in the wrapper, when they are not a plain Text node. */
  runElements: HTMLElement[];
  /** Inline SVG of an icon layer. */
  icon: SVGSVGElement | null;
  /** Placeholder shown by an image layer without a picture. */
  imagePlaceholder: HTMLElement | null;
  /** Navigation badge (a real element - ::after is the JSONForms badge). */
  link: HTMLElement;
  /** Last applied box/style signature. */
  box: string;
  textValue: string;
  titleValue: string;
  jfKey: string;
  linkValue: string;
  iconSignature: string;
  componentSig: string;
  componentValue: Component | null;
  emphasisValue: "filled" | "outlined";
  emphasisTokenKey: string;
}

interface WorldState {
  inner: HTMLElement;
  views: Map<string, NodeView>;
  seen: Set<string>;
  /** What the tree was last drawn for. */
  drawn: { doc: DesignDoc; revision: number; icons: number; editingId: string | null; editingTitleId: string | null } | null;
}

const WORLDS = new WeakMap<HTMLElement, WorldState>();

function worldState(world: HTMLElement): WorldState {
  let state = WORLDS.get(world);
  if (!state) {
    world.replaceChildren();
    const inner = el("div", "world-inner");
    world.appendChild(inner);
    state = { inner, views: new Map(), seen: new Set(), drawn: null };
    WORLDS.set(world, state);
  }
  return state;
}

function createView(node: DesignNode): NodeView {
  const wrapper = el("div", `node node-${node.type}`);
  wrapper.dataset.id = node.id;
  let content: HTMLElement;
  let title: HTMLElement | null = null;
  let text: Text | null = null;
  let icon: SVGSVGElement | null = null;
  let imagePlaceholder: HTMLElement | null = null;

  if (node.type === "frame") {
    title = el("span", "frame-title");
    wrapper.appendChild(title);
    content = el("div", "frame-content");
    content.style.position = "absolute";
    content.style.overflow = clipsContent(node) ? "hidden" : "visible";
    wrapper.appendChild(content);
  } else {
    if (node.type === "text") {
      text = document.createTextNode("");
      wrapper.appendChild(text);
    }
    if (node.type === "icon") {
      icon = document.createElementNS("http://www.w3.org/2000/svg", "svg") as SVGSVGElement;
      icon.setAttribute("class", "icon-glyph");
      icon.setAttribute("aria-hidden", "true");
      wrapper.appendChild(icon);
    }
    if (node.type === "image") {
      imagePlaceholder = el("span", "image-placeholder");
      imagePlaceholder.innerHTML =
        '<span class="image-placeholder-card"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4.5" width="18" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="M4.8 17l5.2-4.4 3.8 3.2 2.6-2.2 3 2.8"/></svg><span>Image</span></span>';
      wrapper.appendChild(imagePlaceholder);
    }
    content = el("div", "node-children");
    content.style.position = "absolute";
    content.style.inset = "0";
    wrapper.appendChild(content);
  }

  const link = el("span", "link-badge");
  link.style.display = "none";
  wrapper.appendChild(link);

  return {
    wrapper, content, title, text, runElements: [], icon, imagePlaceholder, link, box: "", textValue: "", titleValue: "", jfKey: "", linkValue: "", iconSignature: "",
    componentSig: "", componentValue: null, emphasisValue: "outlined", emphasisTokenKey: "",
  };
}

/** Everything that decides the wrapper's (and frame content's) box styles. */
function boxSignature(node: DesignNode, doc: DesignDoc, entry: LayoutEntry, parentX: number, parentY: number): string {
  const x = entry.x - parentX;
  const y = entry.y - parentY;
  let signature = `${x}|${y}|${entry.w}|${entry.h}|${node.radius}|${node.opacity}|${node.visible ? 1 : 0}`;
  if (node.type === "text") {
    signature += `|t|${resolveColor(doc, node.textColor)}|${node.fontSize}|${node.fontWeight}|${node.fontFamily ?? ""}|${node.lineHeight ?? 1.3}|${node.letterSpacing ?? 0}|${node.align}`;
  } else if (node.type === "icon") {
    signature += `|i|${resolveColor(doc, node.textColor)}`;
  } else {
    signature += `|f|${resolveColor(doc, node.fill)}`;
  }
  if (node.border) signature += `|b|${resolveColor(doc, node.border.color)}|${node.border.width}`;
  if (node.shadow) signature += `|s|${node.shadow.x}|${node.shadow.y}|${node.shadow.blur}|${node.shadow.spread}|${resolveColor(doc, node.shadow.color)}`;
  if (node.type === "frame") signature += `|c|${clipsContent(node) ? 1 : 0}`;
  if (node.image !== undefined) {
    signature += `|m|${node.image}|${doc.images?.[node.image]?.length ?? doc.library?.images?.[node.image]?.length ?? 0}`;
    if (node.imageCrop) signature += `|mc|${node.imageCrop.x},${node.imageCrop.y},${node.imageCrop.w},${node.imageCrop.h}`;
    else signature += `|mf|${node.imageFit ?? "contain"}|${node.imageFocus ? `${node.imageFocus.x},${node.imageFocus.y}` : ""}`;
  }
  return signature;
}

function applyView(view: NodeView, node: DesignNode, doc: DesignDoc, entry: LayoutEntry, parentX: number, parentY: number): void {
  const signature = boxSignature(node, doc, entry, parentX, parentY);
  if (signature === view.box) return;
  view.box = signature;

  const { wrapper, content } = view;
  if (!node.visible) {
    wrapper.style.display = "none";
    return;
  }
  wrapper.style.display = "";
  applyBoxStyle(wrapper.style, node, doc, entry.x - parentX, entry.y - parentY, entry.w, entry.h);
  if (node.type === "frame") {
    applyBoxStyle(content.style, node, doc, 0, 0, entry.w, entry.h);
    content.style.position = "absolute";
    content.style.overflow = clipsContent(node) ? "hidden" : "visible";
  }
  if (node.type === "text") {
    wrapper.style.fontSize = `${node.fontSize}px`;
    wrapper.style.fontWeight = String(node.fontWeight);
    wrapper.style.fontFamily = node.fontFamily ?? "";
    wrapper.style.lineHeight = String(node.lineHeight ?? 1.3);
    wrapper.style.letterSpacing = node.letterSpacing ? `${node.letterSpacing}px` : "";
    wrapper.style.color = resolveColor(doc, node.textColor);
    wrapper.style.textAlign = node.align;
  }
  if (node.type === "icon") {
    wrapper.style.color = resolveColor(doc, node.textColor);
  }
}

function runStyle(run: TextRun, node: DesignNode, doc: DesignDoc): Partial<CSSStyleDeclaration> {
  return {
    fontWeight: run.bold ? String(Math.max(600, Math.min(900, node.fontWeight + 200))) : "",
    color: resolveColor(doc, run.color ?? node.textColor),
    fontFamily: run.fontFamily ?? "",
    textDecoration: run.link ? "underline" : "",
  };
}

function updateText(view: NodeView, node: DesignNode, doc: DesignDoc, editing: boolean): void {
  if (editing) return;
  const runs = node.runs && node.runs.length > 0 ? node.runs : null;
  if (runs) {
    const signature = JSON.stringify(runs) + "|" + resolveColor(doc, node.textColor) + "|" + node.fontWeight;
    if (view.textValue === signature) return;
    view.textValue = signature;
    view.text?.remove();
    view.text = null;
    for (const element of view.runElements) element.remove();
    view.runElements = runs.map((run) => {
      const span = document.createElement("span");
      span.className = "text-run";
      span.textContent = run.text;
      const style = runStyle(run, node, doc);
      if (style.fontWeight) span.style.fontWeight = style.fontWeight;
      if (style.color) span.style.color = style.color;
      if (style.fontFamily) span.style.fontFamily = style.fontFamily;
      if (style.textDecoration) span.style.textDecoration = style.textDecoration;
      if (run.link) span.title = run.link;
      view.wrapper.insertBefore(span, view.link);
      return span;
    });
    return;
  }
  if (view.runElements.length > 0) {
    for (const element of view.runElements) element.remove();
    view.runElements = [];
    view.text = document.createTextNode(node.text);
    view.wrapper.insertBefore(view.text, view.link);
    view.textValue = node.text;
    return;
  }
  if (!view.text || view.textValue === node.text) return;
  view.text.nodeValue = node.text;
  view.textValue = node.text;
}

function updateIcon(view: NodeView, node: DesignNode): void {
  if (!view.icon || !node.icon) return;
  const glyph = icons.glyph(node.icon);
  const signature = `${iconKey(node.icon)}|${glyph ? `${glyph.width}x${glyph.height}|${glyph.body}` : ""}`;
  if (view.iconSignature === signature) return;
  view.iconSignature = signature;
  if (!glyph) {
    view.icon.replaceChildren();
    return;
  }
  view.icon.setAttribute("viewBox", `0 0 ${glyph.width} ${glyph.height}`);
  view.icon.innerHTML = glyph.body;
}

function updateTitle(view: NodeView, node: DesignNode, editing: boolean): void {
  if (!view.title || editing) return;
  const wanted = node.jsonforms ? "" : node.name;
  if (view.titleValue !== wanted) {
    view.title.textContent = wanted;
    view.titleValue = wanted;
  }
  view.title.style.display = node.jsonforms ? "none" : "";
}

function updateImagePlaceholder(view: NodeView, node: DesignNode, doc: DesignDoc): void {
  if (!view.imagePlaceholder) return;
  const hasImage = imageOf(doc, node) !== null;
  const display = hasImage ? "none" : "";
  if (view.imagePlaceholder.style.display !== display) view.imagePlaceholder.style.display = display;
  if (hasImage) {
    if (view.wrapper.dataset.hasImage !== "true") view.wrapper.dataset.hasImage = "true";
  } else if (view.wrapper.dataset.hasImage !== undefined) delete view.wrapper.dataset.hasImage;
}

function updateBadge(view: NodeView, node: DesignNode, dataSchema: unknown): void {
  const meta = node.jsonforms;
  const key = meta ? `${meta.type}|${typeof meta.scope === "string" ? meta.scope : ""}|${JSON.stringify(meta.options ?? {})}` : "";
  if (key !== view.jfKey) {
    view.jfKey = key;
    if (!meta) {
      delete view.wrapper.dataset.jf;
    } else {
      view.wrapper.dataset.jf = meta.type === "Control" ? controlInfo(meta, dataSchema).mui : meta.type;
    }
  }

  const link = linkOf(node);
  const wanted = link ? `→ ${link.screen}${link.state ? ` · ${link.state}` : ""}` : "";
  if (wanted !== view.linkValue) {
    view.linkValue = wanted;
    view.link.textContent = wanted;
    view.link.style.display = link ? "" : "none";
    if (link) view.wrapper.dataset.link = link.screen;
    else delete view.wrapper.dataset.link;
  }
}

/** Marks which component a layer stands for, so a component look can style it. */
function updateComponent(view: NodeView, node: DesignNode, doc: DesignDoc, isRoot: boolean, tokenKey: string): void {
  const dataset = view.wrapper.dataset;
  if (!node.component && node.type !== "frame" && node.type !== "rect" && node.type !== "ellipse") {
    if (view.componentSig === "plain") return;
    view.componentSig = "plain";
    view.componentValue = null;
    delete dataset.component;
    delete dataset.emphasis;
    return;
  }
  let signature: string;
  if (node.component) {
    signature = `c:${node.component}|${node.type}|${node.name}|${node.w}|${node.h}|${node.fill}|${node.border !== null ? 1 : 0}|${node.link ? 1 : 0}|${isRoot ? 1 : 0}`;
  } else {
    let visible = 0;
    let only = "";
    for (const child of node.children) {
      if (!child.visible) continue;
      visible += 1;
      if (visible === 1) only = child.type === "text" ? `text:${child.align}` : child.type;
      if (visible > 1) break;
    }
    signature = `${isRoot ? 1 : 0}|${node.type}|${node.name}|${node.w}|${node.h}|${node.fill}|${node.border !== null ? 1 : 0}|${node.link ? 1 : 0}|${visible}|${only}`;
  }
  if (signature !== view.componentSig) {
    view.componentSig = signature;
    view.componentValue = componentOf(node, isRoot);
    view.emphasisTokenKey = "";
  }
  const component = view.componentValue;
  if (!component) {
    delete dataset.component;
    delete dataset.emphasis;
    return;
  }
  if (view.emphasisTokenKey !== tokenKey) {
    view.emphasisValue = emphasisOf(doc, node);
    view.emphasisTokenKey = tokenKey;
  }
  if (dataset.component !== component) dataset.component = component;
  if (dataset.emphasis !== view.emphasisValue) dataset.emphasis = view.emphasisValue;
}

/** Puts `desired` in order, moving only what is out of place. */
function reconcileChildren(container: HTMLElement, desired: HTMLElement[]): void {
  for (let index = 0; index < desired.length; index += 1) {
    const element = desired[index];
    const current = container.children[index];
    if (current !== element) container.insertBefore(element, current ?? null);
  }
  while (container.children.length > desired.length) container.lastElementChild?.remove();
}

function markSubtree(node: DesignNode, state: WorldState): void {
  state.seen.add(node.id);
  for (const child of node.children) markSubtree(child, state);
}

function renderNode(
  node: DesignNode,
  doc: DesignDoc,
  layout: Map<string, LayoutEntry>,
  state: WorldState,
  parentX: number,
  parentY: number,
  options: RenderOptions,
  tokenKey: string,
  outerSchema: unknown = doc.jsonforms?.dataSchema,
): HTMLElement {
  const dataSchema = node.formSchema ?? outerSchema;
  let view = state.views.get(node.id);
  if (!view) {
    view = createView(node);
    state.views.set(node.id, view);
  }
  state.seen.add(node.id);

  const entry = layout.get(node.id);
  if (!entry) return view.wrapper;

  // The text being edited keeps its DOM (focus, selection, caret) untouched.
  if (options.editingId === node.id) {
    markSubtree(node, state);
    return view.wrapper;
  }

  applyView(view, node, doc, entry, parentX, parentY);
  if (node.type === "text") updateText(view, node, doc, false);
  if (node.type === "frame") updateTitle(view, node, options.editingTitleId === node.id);
  if (node.jsonforms || node.link || view.jfKey || view.linkValue) updateBadge(view, node, dataSchema);
  if (node.type === "image") updateImagePlaceholder(view, node, doc);
  updateComponent(view, node, doc, entry.parentId === null, tokenKey);
  if (node.type === "icon" && node.icon) {
    icons.ensure([node.icon]);
    updateIcon(view, node);
  }

  if (node.children.length === 0) {
    if (view.content.firstChild) reconcileChildren(view.content, []);
    return view.wrapper;
  }
  const children = node.children.map((child) => renderNode(child, doc, layout, state, entry.x, entry.y, options, tokenKey, dataSchema));
  reconcileChildren(view.content, children);
  return view.wrapper;
}

function sweep(state: WorldState): void {
  for (const [id, view] of state.views) {
    if (!state.seen.has(id)) {
      view.wrapper.remove();
      state.views.delete(id);
    }
  }
  state.seen.clear();
}

// ------------------------------------------------------------ overlay chrome

const HANDLES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"] as const;

function appendScreenBox(overlay: HTMLElement, view: View, box: Rect, className: string): void {
  const at = worldToScreen(view, box.x, box.y);
  const element = el("div", className);
  Object.assign(element.style, { left: `${at.x}px`, top: `${at.y}px`, width: `${box.w * view.zoom}px`, height: `${box.h * view.zoom}px` });
  overlay.appendChild(element);
}

function renderOverlay(refs: CanvasRefs, layout: Map<string, LayoutEntry>, view: View, options: RenderOptions): void {
  const { overlay } = refs;
  const hasChrome = Boolean(
    options.hoverId ||
      options.selection.length > 0 ||
      options.cropId ||
      options.drop ||
      options.guides?.length ||
      options.rulerGuides?.length ||
      options.measurements?.length ||
      options.dragReadout ||
      options.marquee ||
      (options.showComments && options.comments.some((comment) => !comment.resolved)),
  );
  if (!hasChrome && overlay.childElementCount === 0) return;
  overlay.replaceChildren();

  // Hover outline.
  if (options.hoverId && !options.selection.includes(options.hoverId)) {
    const entry = layout.get(options.hoverId);
    if (entry) appendScreenBox(overlay, view, entry, "hover-box");
  }

  // Selection: one outlined box per node, handles only for a single selection.
  const selected = options.selection.map((id) => layout.get(id)).filter((entry): entry is LayoutEntry => Boolean(entry));
  for (const entry of selected) appendScreenBox(overlay, view, entry, "sel-box");
  if (selected.length === 1 && !options.editingId && !options.readOnly && !options.cropId) {
    const entry = selected[0];
    const s = worldToScreen(view, entry.x, entry.y);
    const w = entry.w * view.zoom;
    const h = entry.h * view.zoom;
    for (const handle of HANDLES) {
      const hx = handle.includes("w") ? 0 : handle.includes("e") ? w : w / 2;
      const hy = handle.includes("n") ? 0 : handle.includes("s") ? h : h / 2;
      const dot = el("div", `handle handle-${handle}`);
      Object.assign(dot.style, { left: `${s.x + hx}px`, top: `${s.y + hy}px` });
      dot.dataset.handle = handle;
      dot.dataset.id = entry.node.id;
      overlay.appendChild(dot);
    }
    const label = el("div", "size-label");
    label.textContent = `${Math.round(entry.w)} × ${Math.round(entry.h)}`;
    Object.assign(label.style, { left: `${s.x}px`, top: `${s.y + h + 6}px` });
    overlay.appendChild(label);
  }

  // Image crop rectangle with its corner handles.
  if (options.cropId && !options.readOnly) {
    const entry = layout.get(options.cropId);
    if (entry && entry.node.type === "image") {
      const crop = entry.node.imageCrop ?? { x: 0, y: 0, w: 1, h: 1 };
      const box = { x: entry.x + crop.x * entry.w, y: entry.y + crop.y * entry.h, w: crop.w * entry.w, h: crop.h * entry.h };
      appendScreenBox(overlay, view, box, "image-crop-box");
      const s = worldToScreen(view, box.x, box.y);
      const w = box.w * view.zoom;
      const h = box.h * view.zoom;
      for (const handle of ["nw", "ne", "se", "sw"] as const) {
        const hx = handle.includes("w") ? 0 : w;
        const hy = handle.includes("n") ? 0 : h;
        const dot = el("div", `crop-handle crop-handle-${handle}`);
        Object.assign(dot.style, { left: `${s.x + hx}px`, top: `${s.y + hy}px` });
        dot.dataset.cropHandle = handle;
        dot.dataset.id = entry.node.id;
        overlay.appendChild(dot);
      }
    }
  }

  if (options.drop) {
    const { parentId, line } = options.drop;
    const target = parentId ? layout.get(parentId) : undefined;
    if (target) appendScreenBox(overlay, view, target, "drop-box");
    if (line) appendScreenBox(overlay, view, line, "drop-line");
  }

  for (const guide of options.guides ?? []) {
    const vertical = guide.axis === "x";
    const from = vertical ? worldToScreen(view, guide.at, guide.from) : worldToScreen(view, guide.from, guide.at);
    const length = `${(guide.to - guide.from) * view.zoom}px`;
    const line = el("div", "center-guide");
    Object.assign(line.style, { left: `${from.x}px`, top: `${from.y}px`, width: vertical ? "1px" : length, height: vertical ? length : "1px" });
    overlay.appendChild(line);
  }

  // Manually placed ruler guides span the viewport.
  for (const guide of options.rulerGuides ?? []) {
    const line = el("div", `ruler-guide ${guide.axis === "x" ? "vertical" : "horizontal"}`);
    line.dataset.guideId = guide.id;
    line.title = "Drag to move, double-click to remove";
    if (guide.axis === "x") {
      const at = worldToScreen(view, guide.at, 0).x;
      Object.assign(line.style, { left: `${at}px`, top: "0", width: "1px", height: "100%" });
    } else {
      const at = worldToScreen(view, 0, guide.at).y;
      Object.assign(line.style, { left: "0", top: `${at}px`, width: "100%", height: "1px" });
    }
    overlay.appendChild(line);
  }

  // Spacing measurements while dragging.
  for (const measurement of options.measurements ?? []) {
    const horizontal = measurement.axis === "x";
    const start = horizontal ? worldToScreen(view, measurement.from, measurement.at) : worldToScreen(view, measurement.at, measurement.from);
    const end = horizontal ? worldToScreen(view, measurement.to, measurement.at) : worldToScreen(view, measurement.at, measurement.to);
    const line = el("div", `measure-line ${measurement.axis}`);
    if (horizontal) {
      Object.assign(line.style, { left: `${Math.min(start.x, end.x)}px`, top: `${start.y}px`, width: `${Math.abs(end.x - start.x)}px`, height: "1px" });
    } else {
      Object.assign(line.style, { left: `${start.x}px`, top: `${Math.min(start.y, end.y)}px`, width: "1px", height: `${Math.abs(end.y - start.y)}px` });
    }
    overlay.appendChild(line);
    const label = el("div", "measure-label");
    label.textContent = `${measurement.label} px`;
    Object.assign(label.style, { left: `${(start.x + end.x) / 2}px`, top: `${(start.y + end.y) / 2}px` });
    overlay.appendChild(label);
  }

  // Live x/y/w/h readout near the dragged layer.
  if (options.dragReadout) {
    const first = selected[0];
    const readout = el("div", "drag-readout");
    const { x, y, w, h } = options.dragReadout;
    readout.textContent = `${Math.round(x)}, ${Math.round(y)} · ${Math.round(w)} × ${Math.round(h)}`;
    if (first) {
      const at = worldToScreen(view, first.x, first.y);
      Object.assign(readout.style, { left: `${at.x}px`, top: `${Math.max(4, at.y - 26)}px` });
    }
    overlay.appendChild(readout);
  }

  // Marquee rectangle.
  if (options.marquee) {
    const m = options.marquee;
    const box = el("div", "marquee");
    Object.assign(box.style, { left: `${m.x}px`, top: `${m.y}px`, width: `${m.w}px`, height: `${m.h}px` });
    overlay.appendChild(box);
  }

  // Comment pins in screen space.
  if (options.showComments) {
    options.comments.forEach((pin, index) => {
      if (pin.resolved) return;
      const s = worldToScreen(view, pin.x, pin.y);
      const dot = el("button", "comment-pin") as HTMLButtonElement;
      dot.type = "button";
      dot.style.left = `${s.x}px`;
      dot.style.top = `${s.y}px`;
      dot.textContent = String(index + 1);
      dot.dataset.commentId = pin.id;
      dot.title = `${pin.author}: ${pin.text}`;
      dot.setAttribute("aria-label", `Comment ${index + 1} by ${pin.author}`);
      overlay.appendChild(dot);
    });
  }
}

// ------------------------------------------------------------ entry point

/** Brings the layer elements up to date, skipping whatever cannot have changed. */
function renderTree(world: HTMLElement, doc: DesignDoc, layout: Map<string, LayoutEntry>, options: RenderOptions): void {
  const state = worldState(world);
  const { revision, changedRoots, editingId } = options;
  const editingTitleId = options.editingTitleId ?? null;
  const { drawn } = state;
  const comparable = revision !== undefined && drawn?.doc === doc && drawn.icons === icons.revision && drawn.editingId === editingId && drawn.editingTitleId === editingTitleId;
  if (comparable && drawn.revision === revision) return;
  const untouched = comparable && changedRoots && drawn.revision + 1 === revision ? (node: DesignNode) => !changedRoots.has(node.id) : () => false;

  const tokenKey = JSON.stringify(doc.tokens) + (doc.library ? JSON.stringify(doc.library.tokens) : "");
  const roots = doc.root.map((node) => {
    const view = untouched(node) ? state.views.get(node.id) : undefined;
    if (!view) return renderNode(node, doc, layout, state, 0, 0, options, tokenKey);
    markSubtree(node, state);
    return view.wrapper;
  });
  reconcileChildren(state.inner, roots);
  sweep(state);
  state.drawn = revision === undefined ? null : { doc, revision, icons: icons.revision, editingId, editingTitleId };

  // Screens are root frames: expose id, state and start for the canvas chrome.
  doc.root.forEach((node, index) => {
    const wrapper = roots[index];
    if (!wrapper || node.type !== "frame") return;
    const screen = screenIdOf(node);
    const state = screenStateOf(node);
    if (wrapper.dataset.screen !== screen) wrapper.dataset.screen = screen;
    if (wrapper.dataset.state !== state) wrapper.dataset.state = state;
    if (node.screen?.start) {
      if (wrapper.dataset.start !== "true") wrapper.dataset.start = "true";
    } else if (wrapper.dataset.start !== undefined) delete wrapper.dataset.start;
  });
}

export function renderCanvas(refs: CanvasRefs, doc: DesignDoc, layout: Map<string, LayoutEntry>, view: View, options: RenderOptions): void {
  const { viewport } = refs;

  // Dot grid follows pan and zoom.
  const step = 24 * view.zoom * 2 ** Math.max(0, Math.ceil(Math.log2(0.5 / view.zoom)));
  viewport.style.backgroundSize = `${step}px ${step}px`;
  viewport.style.backgroundPosition = `${view.panX}px ${view.panY}px`;

  renderTree(refs.world, doc, layout, options);
  refs.world.style.transform = `translate(${view.panX}px, ${view.panY}px) scale(${view.zoom})`;
  renderOverlay(refs, layout, view, options);
}
