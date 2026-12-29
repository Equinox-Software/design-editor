// DOM renderer for the infinite canvas: draws the document tree in world
// space and the selection/hover/marquee chrome in screen space.
//
// The world tree is reconciled, not rebuilt: every layer keeps its element
// across renders, and only the properties that actually changed are written.
// That makes a render cheap enough to run on every pointer move.

import { el } from "../ui/dom.ts";
import type { Comment, DesignDoc, DesignNode } from "../core/model.ts";
import { imageOf, resolveColor, type TextRun } from "../core/model.ts";
import { type Bounds, clipsContent, type LayoutEntry, type View } from "../core/layout.ts";
import { controlInfo } from "../core/jsonforms/controls.ts";
import { linkOf, screenIdOf, screenStateOf } from "../core/flow.ts";
import { iconKey, icons } from "../core/icons.ts";
import { dressNode, type Dressed, type Inherited, type Look, type Shadow } from "../core/looks.ts";
import type { Guide } from "../core/snap.ts";
import type { DropPlace } from "../core/structure.ts";
import type { Measurement } from "../core/measurements.ts";
import type { RulerGuide } from "../core/model.ts";
import type { FocusRole } from "../core/accessibility-preview.ts";

export { fitView } from "../core/layout.ts";
export type { View } from "../core/layout.ts";

export interface RenderOptions {
  selection: string[];
  hoverId: string | null;
  marquee: Bounds | null;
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
  /** Layers tagged for the agent, in order. */
  tags?: string[];
  /** Keyboard focus stops in tab order, highlighted on the canvas. */
  focusRings?: Array<{ id: string; index: number; role: FocusRole }>;
  /** UI library whose component look the layers are shown in. */
  look?: Look;
  /** Identifies the document content; the layer tree is left alone while it stays the same. */
  revision?: number;
  /** Root layers the step from the previous revision stayed within. */
  changedRoots?: ReadonlySet<string> | null;
}

type Rect = { x: number; y: number; w: number; h: number };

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

function applyBoxStyle(style: CSSStyleDeclaration, node: DesignNode, doc: DesignDoc, x: number, y: number, w: number, h: number, shadow: Shadow[] = []): void {
  style.left = `${x}px`;
  style.top = `${y}px`;
  style.width = `${w}px`;
  style.height = `${h}px`;
  style.borderRadius = node.type === "ellipse" ? "50%" : `${node.radius}px`;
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
  const line = node.border ? [`inset 0 0 0 ${node.border.width}px ${resolveColor(doc, node.border.color)}`] : [];
  const designed = node.shadow ? [node.shadow] : [];
  const drops = [...shadow.map((drop) => ({ x: 0, ...drop })), ...designed];
  style.boxShadow = [...line, ...drops.map(({ x, y, blur, spread, color }) => `${x}px ${y}px ${blur}px ${spread}px ${resolveColor(doc, color)}`)].join(", ");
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
  /** What the layer covers; made for the layers that cover something. */
  tracks: HTMLElement | null;
  tracksValue: string;
  iconSignature: string;
  titleDisplay: string;
  placeholderDisplay: string;
  domHasImage: boolean | null;
  domScreen: string | null;
  domScreenState: string | null;
  domStart: boolean | null;
  childElements: HTMLElement[];
  seen: number;
}

interface WorldState {
  inner: HTMLElement;
  views: Map<string, NodeView>;
  generation: number;
  gridSize: string;
  gridPosition: string;
  zoom: string;
  transform: string;
  /** What the tree was last drawn for. */
  drawn: { doc: DesignDoc; revision: number; icons: number; look: Look | undefined; editingId: string | null; editingTitleId: string | null } | null;
}

const WORLDS = new WeakMap<HTMLElement, WorldState>();

function worldState(world: HTMLElement): WorldState {
  let state = WORLDS.get(world);
  if (!state) {
    world.replaceChildren();
    const inner = el("div", "world-inner");
    world.appendChild(inner);
    state = { inner, views: new Map(), generation: 0, gridSize: "", gridPosition: "", zoom: "", transform: "", drawn: null };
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
    wrapper,
    content,
    title,
    text,
    runElements: [],
    icon,
    imagePlaceholder,
    link,
    box: "",
    textValue: "",
    titleValue: "",
    jfKey: "",
    linkValue: "",
    tracks: null,
    tracksValue: "",
    iconSignature: "",
    titleDisplay: "",
    placeholderDisplay: "",
    domHasImage: null,
    domScreen: null,
    domScreenState: null,
    domStart: null,
    childElements: [],
    seen: 0,
  };
}

/** Everything that decides the wrapper's (and frame content's) box styles. */
function boxSignature({ node, shadow, font, uppercase, motion }: Dressed, doc: DesignDoc, entry: LayoutEntry, parentX: number, parentY: number): string {
  const x = entry.x - parentX;
  const y = entry.y - parentY;
  let signature = `${x}|${y}|${entry.w}|${entry.h}|${node.radius}|${node.opacity}|${node.visible ? 1 : 0}|${font}|${uppercase ? 1 : 0}|${motion ?? ""}`;
  if (node.type === "text") {
    signature += `|t|${resolveColor(doc, node.textColor)}|${node.fontSize}|${node.fontWeight}|${node.fontFamily ?? ""}|${node.lineHeight ?? 1.3}|${node.letterSpacing ?? 0}|${node.align}`;
  } else if (node.type === "icon") {
    signature += `|i|${resolveColor(doc, node.textColor)}`;
  } else {
    signature += `|f|${resolveColor(doc, node.fill)}`;
  }
  if (node.border) signature += `|b|${resolveColor(doc, node.border.color)}|${node.border.width}`;
  if (node.shadow) signature += `|s|${node.shadow.x}|${node.shadow.y}|${node.shadow.blur}|${node.shadow.spread}|${resolveColor(doc, node.shadow.color)}`;
  for (const { y: offset, blur, spread, color } of shadow) signature += `|ls|${offset}|${blur}|${spread}|${color}`;
  if (node.type === "frame") signature += `|c|${clipsContent(node) ? 1 : 0}`;
  if (node.image !== undefined) {
    signature += `|m|${node.image}|${doc.images?.[node.image]?.length ?? doc.library?.images?.[node.image]?.length ?? 0}`;
    if (node.imageCrop) signature += `|mc|${node.imageCrop.x},${node.imageCrop.y},${node.imageCrop.w},${node.imageCrop.h}`;
    else signature += `|mf|${node.imageFit ?? "contain"}|${node.imageFocus ? `${node.imageFocus.x},${node.imageFocus.y}` : ""}`;
  }
  return signature;
}

function applyView(view: NodeView, dressed: Dressed, doc: DesignDoc, entry: LayoutEntry, parentX: number, parentY: number): void {
  const { node } = dressed;
  const signature = boxSignature(dressed, doc, entry, parentX, parentY);
  if (signature === view.box) return;
  view.box = signature;

  const { wrapper, content } = view;
  if (!node.visible) {
    wrapper.style.display = "none";
    return;
  }
  wrapper.style.display = "";
  applyBoxStyle(wrapper.style, node, doc, entry.x - parentX, entry.y - parentY, entry.w, entry.h, dressed.shadow);
  if (node.type === "frame") {
    applyBoxStyle(content.style, node, doc, 0, 0, entry.w, entry.h);
    content.style.position = "absolute";
    content.style.overflow = clipsContent(node) ? "hidden" : "visible";
  }
  if (node.type === "text") {
    wrapper.style.fontSize = `${node.fontSize}px`;
    wrapper.style.fontWeight = String(node.fontWeight);
    wrapper.style.lineHeight = String(node.lineHeight ?? 1.3);
    wrapper.style.letterSpacing = node.letterSpacing ? `${node.letterSpacing}px` : "";
    wrapper.style.color = resolveColor(doc, node.textColor);
    wrapper.style.textAlign = node.align;
    wrapper.style.fontFamily = node.fontFamily ?? dressed.font;
    wrapper.style.textTransform = dressed.uppercase ? "uppercase" : "";
  }
  if (node.type === "icon") {
    wrapper.style.color = resolveColor(doc, node.textColor);
  }
  if (dressed.motion) {
    wrapper.dataset.motion = dressed.motion;
    wrapper.style.color = dressed.inherited.color ?? "";
  } else if (wrapper.dataset.motion) {
    delete wrapper.dataset.motion;
    wrapper.style.color = "";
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
    const runColors = runs.map((run) => resolveColor(doc, run.color ?? node.textColor)).join("\u0001");
    const signature = JSON.stringify(runs) + "|" + resolveColor(doc, node.textColor) + "|" + node.fontWeight + "|" + runColors;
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
  const display = node.jsonforms ? "none" : "";
  if (view.titleDisplay !== display) {
    view.titleDisplay = display;
    view.title.style.display = display;
  }
}

function updateImagePlaceholder(view: NodeView, node: DesignNode, doc: DesignDoc): void {
  if (!view.imagePlaceholder) return;
  const hasImage = imageOf(doc, node) !== null;
  const display = hasImage ? "none" : "";
  if (view.placeholderDisplay !== display) {
    view.placeholderDisplay = display;
    view.imagePlaceholder.style.display = display;
  }
  if (view.domHasImage !== hasImage) {
    view.domHasImage = hasImage;
    if (hasImage) view.wrapper.dataset.hasImage = "true";
    else delete view.wrapper.dataset.hasImage;
  }
}

function updateTracks(view: NodeView, node: DesignNode): void {
  const [first, ...more] = node.tracks ?? [];
  const wanted = first === undefined ? "" : `${first}${more.length > 0 ? ` +${more.length}` : ""}`;
  if (wanted === view.tracksValue) return;
  view.tracksValue = wanted;
  if (!view.tracks) {
    view.tracks = el("span", "track-badge");
    view.wrapper.append(view.tracks);
  }
  view.tracks.textContent = wanted;
  view.tracks.style.display = wanted ? "" : "none";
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

/** Puts `desired` in order, moving only what is out of place. */
function reconcileChildren(container: HTMLElement, desired: HTMLElement[]): void {
  for (let index = 0; index < desired.length; index += 1) {
    const element = desired[index];
    const current = container.children[index];
    if (current !== element) container.insertBefore(element, current ?? null);
  }
  while (container.children.length > desired.length) container.lastElementChild?.remove();
}

function sameElements(a: HTMLElement[], b: HTMLElement[]): boolean {
  if (a.length !== b.length) return false;
  for (let index = 0; index < a.length; index += 1) if (a[index] !== b[index]) return false;
  return true;
}

function markSubtree(node: DesignNode, state: WorldState): void {
  const view = state.views.get(node.id);
  if (view) view.seen = state.generation;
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
  outerStyle?: Inherited,
): HTMLElement {
  const dataSchema = node.formSchema ?? outerSchema;
  let view = state.views.get(node.id);
  if (!view) {
    view = createView(node);
    state.views.set(node.id, view);
  }
  view.seen = state.generation;

  const entry = layout.get(node.id);
  if (!entry) return view.wrapper;

  // The text being edited keeps its DOM (focus, selection, caret) untouched.
  if (options.editingId === node.id) {
    markSubtree(node, state);
    return view.wrapper;
  }

  const dressed = dressNode(doc, node, entry.parentId === null, options.look ?? "design", outerStyle);
  applyView(view, dressed, doc, entry, parentX, parentY);
  if (node.type === "text") updateText(view, dressed.node, doc, false);
  if (node.type === "frame") updateTitle(view, node, options.editingTitleId === node.id);
  if (node.jsonforms || node.link || view.jfKey || view.linkValue) updateBadge(view, node, dataSchema);
  if (node.tracks || view.tracksValue) updateTracks(view, node);
  if (node.type === "image") updateImagePlaceholder(view, node, doc);
  if (node.type === "icon" && node.icon) {
    icons.ensure([node.icon]);
    updateIcon(view, node);
  }

  if (node.children.length === 0) {
    if (view.childElements.length > 0) {
      view.childElements = [];
      reconcileChildren(view.content, []);
    }
    return view.wrapper;
  }
  const children = new Array<HTMLElement>(node.children.length);
  for (let index = 0; index < node.children.length; index += 1) {
    children[index] = renderNode(node.children[index], doc, layout, state, entry.x, entry.y, options, dataSchema, dressed.inherited);
  }
  if (!sameElements(view.childElements, children)) {
    view.childElements = children;
    reconcileChildren(view.content, children);
  }
  return view.wrapper;
}

function sweep(state: WorldState): void {
  for (const [id, view] of state.views) {
    if (view.seen !== state.generation) {
      view.wrapper.remove();
      state.views.delete(id);
    }
  }
}

// ------------------------------------------------------------ overlay chrome

const HANDLES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"] as const;
const OVERLAYS = new WeakMap<HTMLElement, Map<string, HTMLElement>>();

function syncOverlayChildren(overlay: HTMLElement, wanted: HTMLElement[]): void {
  const keep = new Set<HTMLElement>(wanted);
  for (const child of [...overlay.children]) if (!keep.has(child as HTMLElement)) child.remove();
  let current = overlay.firstElementChild;
  for (const element of wanted) {
    if (element === current) current = current.nextElementSibling;
    else overlay.insertBefore(element, current);
  }
}

function renderOverlay(refs: CanvasRefs, layout: Map<string, LayoutEntry>, view: View, options: RenderOptions): void {
  const { overlay } = refs;
  let slots = OVERLAYS.get(overlay);
  if (!slots) {
    slots = new Map();
    OVERLAYS.set(overlay, slots);
  }
  const hasChrome = Boolean(
    options.hoverId ||
    options.selection.length > 0 ||
    options.cropId ||
    options.drop ||
    options.guides?.length ||
    options.rulerGuides?.length ||
    options.focusRings?.length ||
    options.measurements?.length ||
    options.dragReadout ||
    options.marquee ||
    (options.showComments && options.comments.some((comment) => !comment.resolved)),
  );
  if (!hasChrome) {
    if (overlay.childElementCount === 0 && slots.size === 0) return;
    for (const element of slots.values()) element.remove();
    slots.clear();
    overlay.replaceChildren();
    return;
  }

  const wanted: HTMLElement[] = [];
  const used = new Set<string>();
  const slot = (key: string, tag: "div" | "button" = "div"): HTMLElement => {
    let element = slots.get(key);
    if (!element || element.tagName.toLowerCase() !== tag) {
      element?.remove();
      element = el(tag, "");
      slots.set(key, element);
    }
    used.add(key);
    wanted.push(element);
    return element;
  };
  const styleBox = (element: HTMLElement, box: Rect, className: string): HTMLElement => {
    if (element.className !== className) element.className = className;
    const at = worldToScreen(view, box.x, box.y);
    element.style.left = `${at.x}px`;
    element.style.top = `${at.y}px`;
    element.style.width = `${box.w * view.zoom}px`;
    element.style.height = `${box.h * view.zoom}px`;
    return element;
  };

  // Hover outline.
  if (options.hoverId && !options.selection.includes(options.hoverId)) {
    const entry = layout.get(options.hoverId);
    if (entry) styleBox(slot("hover"), entry, "hover-box");
  }

  // Selection: one outlined box per node, handles only for a single selection.
  const selected = options.selection.map((id) => layout.get(id)).filter((entry): entry is LayoutEntry => Boolean(entry));
  for (const entry of selected) styleBox(slot(`sel:${entry.node.id}`), entry, "sel-box");
  if (selected.length === 1 && !options.editingId && !options.readOnly && !options.cropId && !selected[0].node.locked) {
    const entry = selected[0];
    const s = worldToScreen(view, entry.x, entry.y);
    const w = entry.w * view.zoom;
    const h = entry.h * view.zoom;
    for (const handle of HANDLES) {
      const hx = handle.includes("w") ? 0 : handle.includes("e") ? w : w / 2;
      const hy = handle.includes("n") ? 0 : handle.includes("s") ? h : h / 2;
      const dot = slot(`handle:${entry.node.id}:${handle}`);
      const className = `handle handle-${handle}`;
      if (dot.className !== className) dot.className = className;
      dot.style.left = `${s.x + hx}px`;
      dot.style.top = `${s.y + hy}px`;
      if (dot.dataset.handle !== handle) dot.dataset.handle = handle;
      if (dot.dataset.id !== entry.node.id) dot.dataset.id = entry.node.id;
    }
    const label = slot("size-label");
    if (label.className !== "size-label") label.className = "size-label";
    const text = `${Math.round(entry.w)} × ${Math.round(entry.h)}`;
    if (label.textContent !== text) label.textContent = text;
    label.style.left = `${s.x}px`;
    label.style.top = `${s.y + h + 6}px`;
  }

  // Image crop rectangle with its corner handles.
  if (options.cropId && !options.readOnly) {
    const entry = layout.get(options.cropId);
    if (entry && entry.node.type === "image") {
      const crop = entry.node.imageCrop ?? { x: 0, y: 0, w: 1, h: 1 };
      const box = { x: entry.x + crop.x * entry.w, y: entry.y + crop.y * entry.h, w: crop.w * entry.w, h: crop.h * entry.h };
      styleBox(slot("crop-box"), box, "image-crop-box");
      const s = worldToScreen(view, box.x, box.y);
      const w = box.w * view.zoom;
      const h = box.h * view.zoom;
      for (const handle of ["nw", "ne", "se", "sw"] as const) {
        const hx = handle.includes("w") ? 0 : w;
        const hy = handle.includes("n") ? 0 : h;
        const dot = slot(`crop-handle:${handle}`);
        const className = `crop-handle crop-handle-${handle}`;
        if (dot.className !== className) dot.className = className;
        dot.style.left = `${s.x + hx}px`;
        dot.style.top = `${s.y + hy}px`;
        if (dot.dataset.cropHandle !== handle) dot.dataset.cropHandle = handle;
        if (dot.dataset.id !== entry.node.id) dot.dataset.id = entry.node.id;
      }
    }
  }

  // Layers tagged for the agent.
  (options.tags ?? []).forEach((id, index) => {
    const entry = layout.get(id);
    if (!entry) return;
    const box = styleBox(slot(`tag:${id}`), entry, "tag-box");
    let label = box.firstElementChild as HTMLElement | null;
    if (!label) {
      label = el("span", "tag-label");
      box.appendChild(label);
    }
    const text = `@${index + 1}`;
    if (label.textContent !== text) label.textContent = text;
  });

  if (options.drop) {
    const { parentId, line } = options.drop;
    const target = parentId ? layout.get(parentId) : undefined;
    if (target) styleBox(slot("drop-box"), target, "drop-box");
    if (line) styleBox(slot("drop-line"), line, "drop-line");
  }

  (options.guides ?? []).forEach((guide, index) => {
    const vertical = guide.axis === "x";
    const from = vertical ? worldToScreen(view, guide.at, guide.from) : worldToScreen(view, guide.from, guide.at);
    const length = `${(guide.to - guide.from) * view.zoom}px`;
    const line = slot(`guide:${index}`);
    if (line.className !== "center-guide") line.className = "center-guide";
    line.style.left = `${from.x}px`;
    line.style.top = `${from.y}px`;
    line.style.width = vertical ? "1px" : length;
    line.style.height = vertical ? length : "1px";
  });

  // Manually placed ruler guides span the viewport, with their coordinate on a small label.
  for (const guide of options.rulerGuides ?? []) {
    const vertical = guide.axis === "x";
    const line = slot(`ruler:${guide.id}`);
    const className = `ruler-guide ${vertical ? "vertical" : "horizontal"}`;
    if (line.className !== className) line.className = className;
    if (line.dataset.guideId !== guide.id) line.dataset.guideId = guide.id;
    const title = `${vertical ? "Vertical" : "Horizontal"} guide at ${Math.round(guide.at)} px · drag to move, double-click to remove`;
    if (line.title !== title) line.title = title;
    const at = vertical ? worldToScreen(view, guide.at, 0).x : worldToScreen(view, 0, guide.at).y;
    if (vertical) {
      line.style.left = `${at}px`;
      line.style.top = "0";
      line.style.width = "1px";
      line.style.height = "100%";
    } else {
      line.style.left = "0";
      line.style.top = `${at}px`;
      line.style.width = "100%";
      line.style.height = "1px";
    }
    const label = slot(`ruler-label:${guide.id}`);
    const labelClass = `ruler-guide-label ${vertical ? "vertical" : "horizontal"}`;
    if (label.className !== labelClass) label.className = labelClass;
    if (label.dataset.guideId !== guide.id) label.dataset.guideId = guide.id;
    const text = String(Math.round(guide.at));
    if (label.textContent !== text) label.textContent = text;
    if (vertical) {
      label.style.left = `${at + 4}px`;
      label.style.top = "12px";
    } else {
      label.style.left = "12px";
      label.style.top = `${at + 4}px`;
    }
  }

  // Accessibility preview: numbered focus rings in tab order.
  for (const stop of options.focusRings ?? []) {
    const entry = layout.get(stop.id);
    if (!entry) continue;
    const box = styleBox(slot(`focus:${stop.id}`), entry, `focus-ring ${stop.role}`);
    box.dataset.focusIndex = String(stop.index);
    const s = worldToScreen(view, entry.x, entry.y);
    const badge = slot(`focus-label:${stop.id}`);
    const badgeClass = `focus-order ${stop.role}`;
    if (badge.className !== badgeClass) badge.className = badgeClass;
    const text = String(stop.index);
    if (badge.textContent !== text) badge.textContent = text;
    badge.style.left = `${s.x - 8}px`;
    badge.style.top = `${s.y - 8}px`;
  }

  // Spacing measurements while dragging.
  (options.measurements ?? []).forEach((measurement, index) => {
    const horizontal = measurement.axis === "x";
    const start = horizontal ? worldToScreen(view, measurement.from, measurement.at) : worldToScreen(view, measurement.at, measurement.from);
    const end = horizontal ? worldToScreen(view, measurement.to, measurement.at) : worldToScreen(view, measurement.at, measurement.to);
    const line = slot(`measure:${index}:line`);
    const className = `measure-line ${measurement.axis}`;
    if (line.className !== className) line.className = className;
    if (horizontal) {
      line.style.left = `${Math.min(start.x, end.x)}px`;
      line.style.top = `${start.y}px`;
      line.style.width = `${Math.abs(end.x - start.x)}px`;
      line.style.height = "1px";
    } else {
      line.style.left = `${start.x}px`;
      line.style.top = `${Math.min(start.y, end.y)}px`;
      line.style.width = "1px";
      line.style.height = `${Math.abs(end.y - start.y)}px`;
    }
    const label = slot(`measure:${index}:label`);
    if (label.className !== "measure-label") label.className = "measure-label";
    const text = `${measurement.label} px`;
    if (label.textContent !== text) label.textContent = text;
    label.style.left = `${(start.x + end.x) / 2}px`;
    label.style.top = `${(start.y + end.y) / 2}px`;
  });

  // Live x/y/w/h readout near the dragged layer.
  if (options.dragReadout) {
    const first = selected[0];
    const readout = slot("drag-readout");
    if (readout.className !== "drag-readout") readout.className = "drag-readout";
    const { x, y, w, h } = options.dragReadout;
    const text = `${Math.round(x)}, ${Math.round(y)} · ${Math.round(w)} × ${Math.round(h)}`;
    if (readout.textContent !== text) readout.textContent = text;
    if (first) {
      const at = worldToScreen(view, first.x, first.y);
      readout.style.left = `${at.x}px`;
      readout.style.top = `${Math.max(4, at.y - 26)}px`;
    }
  }

  // Marquee rectangle.
  if (options.marquee) {
    const m = options.marquee;
    const box = slot("marquee");
    if (box.className !== "marquee") box.className = "marquee";
    box.style.left = `${m.x}px`;
    box.style.top = `${m.y}px`;
    box.style.width = `${m.w}px`;
    box.style.height = `${m.h}px`;
  }

  // Comment pins in screen space.
  if (options.showComments) {
    options.comments.forEach((pin, index) => {
      if (pin.resolved) return;
      const s = worldToScreen(view, pin.x, pin.y);
      const dot = slot(`comment:${pin.id}`, "button") as HTMLButtonElement;
      if (dot.className !== "comment-pin") dot.className = "comment-pin";
      if (dot.type !== "button") dot.type = "button";
      dot.style.left = `${s.x}px`;
      dot.style.top = `${s.y}px`;
      const text = String(index + 1);
      if (dot.textContent !== text) dot.textContent = text;
      if (dot.dataset.commentId !== pin.id) dot.dataset.commentId = pin.id;
      const title = `${pin.author}: ${pin.text}`;
      if (dot.title !== title) dot.title = title;
      const label = `Comment ${index + 1} by ${pin.author}`;
      if (dot.getAttribute("aria-label") !== label) dot.setAttribute("aria-label", label);
    });
  }

  for (const [key, element] of slots) {
    if (!used.has(key)) {
      element.remove();
      slots.delete(key);
    }
  }
  syncOverlayChildren(overlay, wanted);
}

// ------------------------------------------------------------ entry point

/** Brings the layer elements up to date, skipping whatever cannot have changed. */
function renderTree(world: HTMLElement, doc: DesignDoc, layout: Map<string, LayoutEntry>, options: RenderOptions): void {
  const state = worldState(world);
  const { revision, changedRoots, editingId, look } = options;
  const editingTitleId = options.editingTitleId ?? null;
  const { drawn } = state;
  const comparable =
    revision !== undefined &&
    drawn?.doc === doc &&
    drawn.icons === icons.revision &&
    drawn.look === look &&
    drawn.editingId === editingId &&
    drawn.editingTitleId === editingTitleId;
  if (comparable && drawn.revision === revision) return;
  const untouched = comparable && changedRoots && drawn.revision + 1 === revision ? (node: DesignNode) => !changedRoots.has(node.id) : () => false;

  state.generation += 1;
  const roots = new Array<HTMLElement>(doc.root.length);
  for (let index = 0; index < doc.root.length; index += 1) {
    const node = doc.root[index];
    const view = untouched(node) ? state.views.get(node.id) : undefined;
    if (view) {
      markSubtree(node, state);
      roots[index] = view.wrapper;
    } else {
      roots[index] = renderNode(node, doc, layout, state, 0, 0, options);
    }
  }
  reconcileChildren(state.inner, roots);
  sweep(state);
  state.drawn = revision === undefined ? null : { doc, revision, icons: icons.revision, look, editingId, editingTitleId };

  // Screens are root frames: expose id, state and start for the canvas chrome.
  for (const node of doc.root) {
    if (node.type !== "frame") continue;
    const view = state.views.get(node.id);
    if (!view) continue;
    const screen = screenIdOf(node);
    const screenState = screenStateOf(node);
    const start = Boolean(node.screen?.start);
    if (view.domScreen !== screen) {
      view.domScreen = screen;
      view.wrapper.dataset.screen = screen;
    }
    if (view.domScreenState !== screenState) {
      view.domScreenState = screenState;
      view.wrapper.dataset.state = screenState;
    }
    if (view.domStart !== start) {
      view.domStart = start;
      if (start) view.wrapper.dataset.start = "true";
      else delete view.wrapper.dataset.start;
    }
  }
}

export function renderCanvas(refs: CanvasRefs, doc: DesignDoc, layout: Map<string, LayoutEntry>, view: View, options: RenderOptions): void {
  const { viewport } = refs;
  const state = worldState(refs.world);

  // Dot grid follows pan and zoom.
  const step = 24 * view.zoom * 2 ** Math.max(0, Math.ceil(Math.log2(0.5 / view.zoom)));
  const gridSize = `${step}px ${step}px`;
  if (state.gridSize !== gridSize) {
    viewport.style.backgroundSize = gridSize;
    state.gridSize = gridSize;
  }
  const gridPosition = `${view.panX}px ${view.panY}px`;
  if (state.gridPosition !== gridPosition) {
    viewport.style.backgroundPosition = gridPosition;
    state.gridPosition = gridPosition;
  }

  renderTree(refs.world, doc, layout, options);
  const zoom = String(view.zoom);
  if (state.zoom !== zoom) {
    refs.world.style.setProperty("--zoom", zoom);
    state.zoom = zoom;
  }
  const transform = `translate(${view.panX}px, ${view.panY}px) scale(${view.zoom})`;
  if (state.transform !== transform) {
    refs.world.style.transform = transform;
    state.transform = transform;
  }
  renderOverlay(refs, layout, view, options);
}
