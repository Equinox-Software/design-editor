// DOM renderer for the infinite canvas: draws the document tree in world
// space and the selection/hover/marquee chrome in screen space.
//
// The world tree is reconciled, not rebuilt: every layer keeps its element
// across renders, and only the properties that actually changed are written.
// That makes a render cheap enough to run on every pointer move.

import type { Comment, DesignDoc, DesignNode } from "./model.ts";
import { imageOf, resolveColor } from "./model.ts";
import type { LayoutEntry, View } from "./layout.ts";
import { controlInfo } from "./jsonforms.ts";
import { linkOf, screenIdOf, screenStateOf } from "./flow.ts";
import { iconKey, icons } from "./icons.ts";
import { componentOf, emphasisOf } from "./components.ts";
import type { Guide } from "./snap.ts";
import type { DropPlace } from "./structure.ts";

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
    style.backgroundPosition = "center";
    style.backgroundSize = "contain";
    style.backgroundRepeat = "no-repeat";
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
    content.style.overflow = "hidden";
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

  return { wrapper, content, title, text, icon, imagePlaceholder, link, box: "", textValue: "", titleValue: "", jfKey: "", linkValue: "", iconSignature: "" };
}

/** Everything that decides the wrapper's (and frame content's) box styles. */
function boxSignature(node: DesignNode, doc: DesignDoc, entry: LayoutEntry, parentX: number, parentY: number): string {
  const fill = node.type === "text" ? "" : resolveColor(doc, node.fill);
  const border = node.border ? `${resolveColor(doc, node.border.color)}:${node.border.width}` : "";
  const textColor = node.type === "text" || node.type === "icon" ? resolveColor(doc, node.textColor) : "";
  return [
    entry.x - parentX,
    entry.y - parentY,
    entry.w,
    entry.h,
    node.radius,
    node.opacity,
    fill,
    border,
    node.visible ? 1 : 0,
    node.fontSize,
    node.fontWeight,
    textColor,
    node.align,
    node.image ?? "",
    node.image === undefined ? "" : (doc.images?.[node.image]?.length ?? 0),
  ].join("|");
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
    content.style.overflow = "hidden";
  }
  if (node.type === "text") {
    wrapper.style.fontSize = `${node.fontSize}px`;
    wrapper.style.fontWeight = String(node.fontWeight);
    wrapper.style.color = resolveColor(doc, node.textColor);
    wrapper.style.textAlign = node.align;
  }
  if (node.type === "icon") {
    wrapper.style.color = resolveColor(doc, node.textColor);
  }
}

function updateText(view: NodeView, node: DesignNode, editing: boolean): void {
  if (!view.text || editing || view.textValue === node.text) return;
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
  view.imagePlaceholder.style.display = hasImage ? "none" : "";
  if (hasImage) view.wrapper.dataset.hasImage = "true";
  else delete view.wrapper.dataset.hasImage;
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
function updateComponent(view: NodeView, node: DesignNode, doc: DesignDoc, isRoot: boolean): void {
  const component = componentOf(node, isRoot);
  const { dataset } = view.wrapper;
  if (!component) {
    delete dataset.component;
    delete dataset.emphasis;
    return;
  }
  const emphasis = emphasisOf(doc, node);
  if (dataset.component !== component) dataset.component = component;
  if (dataset.emphasis !== emphasis) dataset.emphasis = emphasis;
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
  updateText(view, node, false);
  updateTitle(view, node, options.editingTitleId === node.id);
  updateBadge(view, node, dataSchema);
  updateImagePlaceholder(view, node, doc);
  updateComponent(view, node, doc, entry.parentId === null);
  if (node.type === "icon" && node.icon) {
    icons.ensure([node.icon]);
    updateIcon(view, node);
  }

  const children = node.children.map((child) => renderNode(child, doc, layout, state, entry.x, entry.y, options, dataSchema));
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
  overlay.replaceChildren();

  // Hover outline.
  if (options.hoverId && !options.selection.includes(options.hoverId)) {
    const entry = layout.get(options.hoverId);
    if (entry) appendScreenBox(overlay, view, entry, "hover-box");
  }

  // Selection: one outlined box per node, handles only for a single selection.
  const selected = options.selection.map((id) => layout.get(id)).filter((entry): entry is LayoutEntry => Boolean(entry));
  for (const entry of selected) appendScreenBox(overlay, view, entry, "sel-box");
  if (selected.length === 1 && !options.editingId && !options.readOnly) {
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

  const roots = doc.root.map((node) => {
    const view = untouched(node) ? state.views.get(node.id) : undefined;
    if (!view) return renderNode(node, doc, layout, state, 0, 0, options);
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
    wrapper.dataset.screen = screenIdOf(node);
    wrapper.dataset.state = screenStateOf(node);
    if (node.screen?.start) wrapper.dataset.start = "true";
    else delete wrapper.dataset.start;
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
