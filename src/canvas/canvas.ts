// DOM renderer for the infinite canvas: draws the document tree in world
// space and the selection/hover/marquee chrome in screen space.
//
// The world tree is reconciled, not rebuilt: every layer keeps its element
// across renders, and only the properties that actually changed are written.
// That makes a render cheap enough to run on every pointer move.

import { el, setClass } from "../ui/dom.ts";
import { OWN_AUTHOR, type Comment, type DesignDoc, type DesignNode, type NodeType, type RulerGuide, type TextRun, clipsContent } from "../core/design/model.ts";
import type { LayoutEntry } from "../core/geometry/layout.ts";
import { controlInfo } from "../core/jsonforms/controls.ts";
import { icons } from "../core/icons/icons.ts";
import { dressNode, type Dressed, type Inherited, type Look, type Shadow } from "../core/components/looks.ts";
import type { Guide } from "../core/geometry/snap.ts";
import type { DropPlace } from "../core/editing/structure.ts";
import type { Measurement } from "../core/geometry/measurements.ts";
import type { FocusRole } from "../core/checks/accessibility-preview.ts";
import { m } from "../paraglide/messages.js";
import { imageOf } from "../core/design/image-embed.ts";
import { resolveColor } from "../core/design/tokens.ts";
import type { Bounds } from "../core/geometry/box.ts";
import type { View } from "../core/geometry/camera.ts";
import { iconKey } from "../core/icons/icon-ref.ts";
import type { IconGlyph } from "../core/icons/icon-set.ts";
import { linkOf } from "../core/flow/links.ts";
import { screenIdOf, screenStateOf } from "../core/flow/screens.ts";

export { fitView } from "../core/geometry/camera.ts";
export type { View } from "../core/geometry/camera.ts";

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

type ColorResolver = (value: string) => string;

function createColorResolver(doc: DesignDoc): ColorResolver {
  const cache = new Map<string, string>();
  return (value: string): string => {
    let resolved = cache.get(value);
    if (resolved === undefined) {
      resolved = resolveColor(doc, value);
      cache.set(value, resolved);
    }
    return resolved;
  };
}

function applyBoxPaint(
  style: CSSStyleDeclaration,
  node: DesignNode,
  resolve: ColorResolver,
  image: string | null,
  clearImage: boolean,
  shadow: Shadow[] = [],
): void {
  style.borderRadius = node.type === "ellipse" ? "50%" : `${node.radius}px`;
  style.opacity = String(node.opacity);
  if (node.type !== "text") {
    const fill = resolve(node.fill);
    style.background = fill === "none" ? "transparent" : fill;
  }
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
  } else if (clearImage) {
    style.backgroundImage = "";
  }
  const line = node.border ? [`inset 0 0 0 ${node.border.width}px ${resolve(node.border.color)}`] : [];
  const designed = node.shadow ? [node.shadow] : [];
  const drops = [...shadow.map((drop) => ({ x: 0, ...drop })), ...designed];
  style.boxShadow = [...line, ...drops.map(({ x, y, blur, spread, color }) => `${x}px ${y}px ${blur}px ${spread}px ${resolve(color)}`)].join(", ");
}

function applyBoxStyle(
  style: CSSStyleDeclaration,
  node: DesignNode,
  resolve: ColorResolver,
  x: number,
  y: number,
  w: number,
  h: number,
  image: string | null,
  clearImage = false,
): void {
  style.left = `${x}px`;
  style.top = `${y}px`;
  style.width = `${w}px`;
  style.height = `${h}px`;
  applyBoxPaint(style, node, resolve, image, clearImage);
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
  /** Last applied geometry/paint state, split so drags only write moving boxes. */
  left: number;
  top: number;
  width: number;
  height: number;
  contentWidth: number;
  contentHeight: number;
  contentPaintVersion: number;
  contentClip: boolean | null;
  paintVersion: number;
  paintMain: string | null;
  paintRadius: number;
  paintOpacity: number;
  paintFontSize: number;
  paintFontWeight: number;
  paintFontFamily: string;
  paintLineHeight: number;
  paintLetterSpacing: number;
  paintAlign: string;
  paintBorder: string | null;
  paintShadow: string | null;
  paintClip: boolean | null;
  paintImageDetails: string | null;
  hidden: boolean;
  textValue: string;
  titleValue: string;
  titleDisplay: string;
  jfKey: string;
  linkValue: string;
  /** What the layer covers; made for the layers that cover something. */
  tracks: HTMLElement | null;
  tracksValue: string;
  paintUppercase: boolean;
  motion: Dressed["motion"];
  motionColor: string;
  iconKeyValue: string;
  iconBody: string;
  iconWidth: number;
  iconHeight: number;
  imageName: string | undefined;
  imageRaw: string | undefined;
  imageUrl: string | null;
  paintedImage: string | null;
  domScreen: string | null;
  domScreenState: string | null;
  domStart: boolean | null;
  placeholderDisplay: string;
  domHasImage: boolean | null;
  childElements: HTMLElement[];
  seen: number;
}

interface WorldState {
  inner: HTMLElement;
  views: Map<string, NodeView>;
  generation: number;
  gridSize: string;
  gridPosition: string;
  transform: string;
  /** What the tree was last drawn for. */
  drawn: { doc: DesignDoc; revision: number; icons: number; look: Look | undefined; editingId: string | null; editingTitleId: string | null } | null;
}

const WORLDS = new WeakMap<HTMLElement, WorldState>();

function worldState(world: HTMLElement): WorldState {
  let state = WORLDS.get(world);
  if (!state) {
    world.replaceChildren();
    const inner = el("div", "world-inner absolute top-0 left-0");
    world.appendChild(inner);
    state = { inner, views: new Map(), generation: 0, gridSize: "", gridPosition: "", transform: "", drawn: null };
    WORLDS.set(world, state);
  }
  return state;
}

const LAYERS: Record<NodeType, string> = {
  frame: "overflow-visible",
  rect: "",
  ellipse: "",
  text: "whitespace-pre-wrap wrap-anywhere leading-[1.3] p-0 overflow-hidden [&.editing]:outline-[1.5px] [&.editing]:outline-primary [&.editing]:cursor-text [&.editing]:select-text",
  icon: "grid place-items-center overflow-hidden",
  image: "",
};

function createView(node: DesignNode): NodeView {
  const wrapper = el("div", `node node-${node.type} absolute select-none ${LAYERS[node.type]}`);
  wrapper.dataset.id = node.id;
  let content: HTMLElement;
  let title: HTMLElement | null = null;
  let text: Text | null = null;
  let icon: SVGSVGElement | null = null;
  let imagePlaceholder: HTMLElement | null = null;

  if (node.type === "frame") {
    title = el(
      "span",
      "frame-title absolute bottom-full left-0 max-w-[calc(100%_*_var(--zoom,1))] transform-[scale(calc(1_/_var(--zoom,1)))] origin-bottom-left mb-[calc(4px_/_var(--zoom,1))] py-px px-1 text-xs text-muted bg-canvas truncate cursor-text rounded-sm [&.editing]:outline-[1.5px] [&.editing]:outline-primary [&.editing]:text-base-content [&.editing]:bg-base-100 [&.editing]:cursor-text [&.editing]:select-text [&.editing]:overflow-visible [&.editing]:max-w-none [&.editing]:text-clip [&.editing]:z-2 [.frame-content_&]:hidden [.preview-world_&]:hidden! [.node[data-state]:not([data-state=default])>&]:after:content-['_·_'_attr(data-state)] [.node[data-state]:not([data-state=default])>&]:after:opacity-55 [.node[data-start=true]>&]:before:content-['▶_'] [.node[data-start=true]>&]:before:text-primary",
    );
    wrapper.appendChild(title);
    content = el(
      "div",
      "frame-content [box-shadow:inherit] [.world-inner>.node>&]:[--zoom:initial] [#world>.world-inner>.node>&]:[&.is-clipped]:[content-visibility:auto]",
    );
    content.style.position = "absolute";
    content.style.overflow = clipsContent(node) ? "hidden" : "visible";
    wrapper.appendChild(content);
  } else {
    if (node.type === "text") {
      text = document.createTextNode("");
      wrapper.appendChild(text);
    }
    if (node.type === "icon") {
      icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      icon.setAttribute("class", "icon-glyph size-full block fill-current pointer-events-none");
      icon.setAttribute("aria-hidden", "true");
      wrapper.appendChild(icon);
    }
    if (node.type === "image") {
      imagePlaceholder = el(
        "span",
        "image-placeholder absolute inset-0 flex items-center justify-center p-2 pointer-events-none [&_svg]:size-7 [&_svg]:fill-none [&_svg]:stroke-current [&_svg]:stroke-[1.5] [&_svg]:[stroke-linecap:round] [&_svg]:[stroke-linejoin:round] [&_svg]:opacity-80",
      );
      imagePlaceholder.innerHTML =
        '<span class="flex items-center gap-1.75 max-w-full py-1.5 px-2.5 border border-base-300 rounded-lg bg-base-100 text-muted text-xs leading-[1.2] shadow-island"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4.5" width="18" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="M4.8 17l5.2-4.4 3.8 3.2 2.6-2.2 3 2.8"/></svg></span>';
      imagePlaceholder.firstElementChild!.append(el("span", "", m.tool_image()));
      wrapper.appendChild(imagePlaceholder);
    }
    content = el("div", "node-children [.world-inner>.node>&]:[--zoom:initial]");
    content.style.position = "absolute";
    content.style.inset = "0";
    wrapper.appendChild(content);
  }

  const link = el(
    "span",
    "link-badge [.preview-world_&]:hidden! absolute right-0 bottom-0 max-w-full py-0 px-1 rounded-sm bg-primary-soft text-primary font-mono text-xs leading-3.5 truncate pointer-events-none [#stage.no-links_&]:hidden",
  );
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
    left: Number.NaN,
    top: Number.NaN,
    width: Number.NaN,
    height: Number.NaN,
    contentWidth: Number.NaN,
    contentHeight: Number.NaN,
    contentPaintVersion: -1,
    contentClip: null,
    paintVersion: 0,
    paintMain: null,
    paintRadius: Number.NaN,
    paintOpacity: Number.NaN,
    paintFontSize: Number.NaN,
    paintFontWeight: Number.NaN,
    paintFontFamily: "",
    paintLineHeight: Number.NaN,
    paintLetterSpacing: Number.NaN,
    paintAlign: "",
    paintBorder: null,
    paintShadow: null,
    paintClip: null,
    paintImageDetails: null,
    hidden: false,
    textValue: "",
    titleValue: "",
    titleDisplay: "",
    jfKey: "",
    linkValue: "",
    iconKeyValue: "",
    iconBody: "",
    iconWidth: 0,
    iconHeight: 0,
    imageName: undefined,
    imageRaw: undefined,
    imageUrl: null,
    paintedImage: null,
    tracks: null,
    tracksValue: "",
    paintUppercase: false,
    motion: undefined,
    motionColor: "",
    domScreen: null,
    domScreenState: null,
    domStart: null,
    placeholderDisplay: "",
    domHasImage: null,
    childElements: [],
    seen: 0,
  };
}

function resolveViewImage(view: NodeView, node: DesignNode, doc: DesignDoc): string | null {
  if (node.image === undefined) {
    if (view.imageName !== undefined || view.imageRaw !== undefined) {
      view.imageName = undefined;
      view.imageRaw = undefined;
      view.imageUrl = null;
    }
    return view.imageUrl;
  }
  const raw = doc.images?.[node.image] ?? doc.library?.images?.[node.image];
  if (view.imageName !== node.image || view.imageRaw !== raw) {
    view.imageName = node.image;
    view.imageRaw = raw;
    view.imageUrl = imageOf(doc, node);
  }
  return view.imageUrl;
}

function applyView(
  view: NodeView,
  { node, shadow: lookShadow, font, uppercase, motion, inherited }: Dressed,
  doc: DesignDoc,
  entry: LayoutEntry,
  parentX: number,
  parentY: number,
  resolve: ColorResolver,
): void {
  const x = entry.x - parentX;
  const y = entry.y - parentY;
  const previousImage = view.paintedImage;
  const image = resolveViewImage(view, node, doc);
  const imageChanged = previousImage !== image;
  const hidden = !node.visible;
  const hiddenChanged = view.hidden !== hidden;
  const leftChanged = view.left !== x;
  const topChanged = view.top !== y;
  const widthChanged = view.width !== entry.w;
  const heightChanged = view.height !== entry.h;

  const main = node.type === "text" || node.type === "icon" ? resolve(node.textColor) : resolve(node.fill);
  const fontFamily = node.fontFamily ?? font;
  const lineHeight = node.lineHeight ?? 1.3;
  const letterSpacing = node.letterSpacing ?? 0;
  const textChanged =
    node.type === "text" &&
    (view.paintFontSize !== node.fontSize ||
      view.paintFontWeight !== node.fontWeight ||
      view.paintFontFamily !== fontFamily ||
      view.paintLineHeight !== lineHeight ||
      view.paintLetterSpacing !== letterSpacing ||
      view.paintAlign !== node.align ||
      view.paintUppercase !== uppercase);
  const border = node.border ? `${node.border.width}|${resolve(node.border.color)}` : "";
  const drops = node.shadow ? [...lookShadow, node.shadow] : lookShadow;
  const shadow = drops.map((drop) => `${"x" in drop ? Number(drop.x) : 0}|${drop.y}|${drop.blur}|${drop.spread}|${resolve(drop.color)}`).join(";");
  const clip = node.type === "frame" && clipsContent(node);
  let imageDetails = "";
  if (node.image !== undefined) {
    if (node.imageCrop) {
      const crop = node.imageCrop;
      imageDetails = `c|${crop.x},${crop.y},${crop.w},${crop.h}`;
    } else {
      const fit = node.imageFit ?? "contain";
      const focus = node.imageFocus;
      imageDetails = `f|${fit}|${focus ? `${focus.x},${focus.y}` : ""}`;
    }
  }
  const paintChanged =
    view.paintMain !== main ||
    view.paintRadius !== node.radius ||
    view.paintOpacity !== node.opacity ||
    textChanged ||
    view.paintBorder !== border ||
    view.paintShadow !== shadow ||
    view.paintClip !== clip ||
    view.paintImageDetails !== imageDetails ||
    imageChanged;
  const motionColor = motion ? (inherited.color ?? "") : "";
  const motionChanged = view.motion !== motion || view.motionColor !== motionColor;
  if (!hiddenChanged && !leftChanged && !topChanged && !widthChanged && !heightChanged && !paintChanged && !motionChanged) return;

  const { wrapper, content } = view;
  if (hidden) {
    if (!view.hidden) {
      wrapper.style.display = "none";
      view.hidden = true;
    }
    return;
  }
  if (view.hidden) {
    wrapper.style.display = "";
    view.hidden = false;
  }
  if (leftChanged) {
    view.left = x;
    wrapper.style.left = `${x}px`;
  }
  if (topChanged) {
    view.top = y;
    wrapper.style.top = `${y}px`;
  }
  if (widthChanged) {
    view.width = entry.w;
    wrapper.style.width = `${entry.w}px`;
  }
  if (heightChanged) {
    view.height = entry.h;
    wrapper.style.height = `${entry.h}px`;
  }
  if (paintChanged) {
    view.paintMain = main;
    view.paintRadius = node.radius;
    view.paintOpacity = node.opacity;
    view.paintedImage = image;
    if (node.type === "text") {
      view.paintFontSize = node.fontSize;
      view.paintFontWeight = node.fontWeight;
      view.paintFontFamily = fontFamily;
      view.paintLineHeight = lineHeight;
      view.paintLetterSpacing = letterSpacing;
      view.paintAlign = node.align;
      view.paintUppercase = uppercase;
    }
    view.paintBorder = border;
    view.paintShadow = shadow;
    view.paintClip = clip;
    view.paintImageDetails = imageDetails;
    view.paintVersion += 1;
    applyBoxPaint(wrapper.style, node, resolve, image, previousImage !== null && image === null, lookShadow);
    if (node.type === "text") {
      wrapper.style.fontSize = `${node.fontSize}px`;
      wrapper.style.fontWeight = String(node.fontWeight);
      wrapper.style.fontFamily = fontFamily;
      wrapper.style.textTransform = uppercase ? "uppercase" : "";
      wrapper.style.lineHeight = String(node.lineHeight ?? 1.3);
      wrapper.style.letterSpacing = node.letterSpacing ? `${node.letterSpacing}px` : "";
      wrapper.style.color = resolve(node.textColor);
      wrapper.style.textAlign = node.align;
    } else if (node.type === "icon") {
      wrapper.style.color = resolve(node.textColor);
    }
  }
  if (node.type === "frame") {
    if (view.contentWidth !== entry.w || view.contentHeight !== entry.h || view.contentPaintVersion !== view.paintVersion || view.contentClip !== clip) {
      view.contentWidth = entry.w;
      view.contentHeight = entry.h;
      view.contentPaintVersion = view.paintVersion;
      view.contentClip = clip;
      applyBoxStyle(content.style, node, resolve, 0, 0, entry.w, entry.h, image, previousImage !== null && image === null);
      content.style.position = "absolute";
      content.style.overflow = clip ? "hidden" : "visible";
      content.classList.toggle("is-clipped", clip);
    }
  }
  if (motionChanged) {
    view.motion = motion;
    view.motionColor = motionColor;
    if (motion) wrapper.dataset.motion = motion;
    else delete wrapper.dataset.motion;
    wrapper.style.color = motionColor;
  }
}

function runStyle(run: TextRun, node: DesignNode, resolve: ColorResolver): Partial<CSSStyleDeclaration> {
  return {
    fontWeight: run.bold ? String(Math.max(600, Math.min(900, node.fontWeight + 200))) : "",
    color: resolve(run.color ?? node.textColor),
    fontFamily: run.fontFamily ?? "",
    textDecoration: run.link ? "underline" : "",
  };
}

function updateText(view: NodeView, node: DesignNode, resolve: ColorResolver, editing: boolean): void {
  if (editing) return;
  const runs = node.runs && node.runs.length > 0 ? node.runs : null;
  if (runs) {
    const runColors = runs.map((run) => resolve(run.color ?? node.textColor)).join("\u0001");
    const signature = `${JSON.stringify(runs)}|${resolve(node.textColor)}|${node.fontWeight}|${runColors}`;
    if (view.textValue === signature) return;
    view.textValue = signature;
    view.text?.remove();
    view.text = null;
    for (const element of view.runElements) element.remove();
    view.runElements = runs.map((run) => {
      const span = document.createElement("span");
      span.className = "text-run whitespace-pre-wrap";
      span.textContent = run.text;
      const style = runStyle(run, node, resolve);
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

function updateIcon(view: NodeView, node: DesignNode, glyph: IconGlyph | null): void {
  if (!view.icon || !node.icon) return;
  const key = iconKey(node.icon);
  const body = glyph?.body ?? "";
  const width = glyph?.width ?? 0;
  const height = glyph?.height ?? 0;
  if (view.iconKeyValue === key && view.iconBody === body && view.iconWidth === width && view.iconHeight === height) return;
  view.iconKeyValue = key;
  view.iconBody = body;
  view.iconWidth = width;
  view.iconHeight = height;
  if (!glyph) {
    view.icon.replaceChildren();
    return;
  }
  view.icon.setAttribute("viewBox", `0 0 ${width} ${height}`);
  view.icon.innerHTML = body;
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
    view.title.style.display = display;
    view.titleDisplay = display;
  }
}

function updateImagePlaceholder(view: NodeView): void {
  if (!view.imagePlaceholder) return;
  const hasImage = view.imageUrl !== null;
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
    view.tracks = el(
      "span",
      "track-badge [.preview-world_&]:hidden! [#stage.no-links_&]:hidden absolute top-0 right-0 py-0 px-1 rounded-sm bg-brand-sun text-[color:#1b1b1a] font-mono text-xs leading-3.5 text-left whitespace-nowrap pointer-events-none [#world>*>.node>&]:top-auto [#world>*>.node>&]:bottom-full [#world>*>.node>&]:mb-[calc(5px_/_var(--zoom,1))] [#world>*>.node>&]:transform-[scale(calc(1_/_var(--zoom,1)))] [#world>*>.node>&]:origin-bottom-right",
    );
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
  resolve: ColorResolver,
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
  applyView(view, dressed, doc, entry, parentX, parentY, resolve);
  if (node.type === "text") updateText(view, dressed.node, resolve, false);
  if (node.type === "frame") updateTitle(view, node, options.editingTitleId === node.id);
  if (node.jsonforms || node.link || view.jfKey || view.linkValue) updateBadge(view, node, dataSchema);
  if (node.tracks || view.tracksValue) updateTracks(view, node);
  if (node.type === "image") updateImagePlaceholder(view);
  if (node.type === "icon" && node.icon) {
    const glyph = icons.glyph(node.icon);
    if (!glyph) void icons.ensure([node.icon]);
    updateIcon(view, node, glyph);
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
    children[index] = renderNode(node.children[index], doc, layout, state, entry.x, entry.y, options, resolve, dataSchema, dressed.inherited);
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
const RESIZE_CURSORS: Record<(typeof HANDLES)[number], string> = {
  nw: "cursor-nwse-resize",
  n: "cursor-ns-resize",
  ne: "cursor-nesw-resize",
  e: "cursor-ew-resize",
  se: "cursor-nwse-resize",
  s: "cursor-ns-resize",
  sw: "cursor-nesw-resize",
  w: "cursor-ew-resize",
};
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
    options.tags?.length ||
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
  const styleBox = (element: HTMLElement, box: Bounds, className: string): HTMLElement => {
    setClass(element, className);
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
    if (entry) styleBox(slot("hover"), entry, "hover-box absolute outline outline-primary/50");
  }

  // Selection: one outlined box per node, handles only for a single selection.
  const selected = options.selection.map((id) => layout.get(id)).filter((entry): entry is LayoutEntry => Boolean(entry));
  for (const entry of selected) styleBox(slot(`sel:${entry.node.id}`), entry, "sel-box absolute outline-[1.5px] outline-primary -outline-offset-1");
  if (selected.length === 1 && !options.editingId && !options.readOnly && !options.cropId && !selected[0].node.locked) {
    const entry = selected[0];
    const s = worldToScreen(view, entry.x, entry.y);
    const w = entry.w * view.zoom;
    const h = entry.h * view.zoom;
    for (const handle of HANDLES) {
      const hx = handle.includes("w") ? 0 : handle.includes("e") ? w : w / 2;
      const hy = handle.includes("n") ? 0 : handle.includes("s") ? h : h / 2;
      const dot = slot(`handle:${entry.node.id}:${handle}`);
      setClass(
        dot,
        `handle absolute size-2 -translate-x-1/2 -translate-y-1/2 bg-handle border-[1.5px] border-primary rounded-xs pointer-events-auto after:absolute after:-inset-1 pointer-coarse:size-3.5 pointer-coarse:after:-inset-2.5 ${RESIZE_CURSORS[handle]}`,
      );
      dot.style.left = `${s.x + hx}px`;
      dot.style.top = `${s.y + hy}px`;
      if (dot.dataset.handle !== handle) dot.dataset.handle = handle;
      if (dot.dataset.id !== entry.node.id) dot.dataset.id = entry.node.id;
    }
    const label = slot("size-label");
    setClass(label, "size-label absolute py-px px-1.25 rounded-sm bg-primary text-primary-content text-xs whitespace-nowrap pointer-events-none");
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
      styleBox(slot("crop-box"), box, "absolute outline-[1.5px] outline-dashed outline-primary bg-primary/8 pointer-events-none");
      const s = worldToScreen(view, box.x, box.y);
      const w = box.w * view.zoom;
      const h = box.h * view.zoom;
      for (const handle of ["nw", "ne", "se", "sw"] as const) {
        const hx = handle.includes("w") ? 0 : w;
        const hy = handle.includes("n") ? 0 : h;
        const dot = slot(`crop-handle:${handle}`);
        setClass(
          dot,
          `crop-handle absolute size-3 -translate-x-1/2 -translate-y-1/2 bg-handle border-2 border-primary rounded-full pointer-events-auto shadow-[0_1px_3px_rgba(0,0,0,0.25)] ${RESIZE_CURSORS[handle]}`,
        );
        dot.style.left = `${s.x + hx}px`;
        dot.style.top = `${s.y + hy}px`;
        if (dot.dataset.cropHandle !== handle) dot.dataset.cropHandle = handle;
        if (dot.dataset.id !== entry.node.id) dot.dataset.id = entry.node.id;
      }
    }
  }
  options.tags?.forEach((id, index) => {
    const entry = layout.get(id);
    if (!entry) return;
    const box = styleBox(slot(`tag:${id}`), entry, "tag-box absolute outline-[1.5px] outline-dashed outline-primary outline-offset-2");
    const label =
      box.firstElementChild ??
      box.appendChild(el("span", "absolute -top-2.5 -right-2 py-px px-1.25 rounded-lg bg-primary text-white text-xs font-[650] leading-[1.4]"));
    const text = `@${index + 1}`;
    if (label.textContent !== text) label.textContent = text;
  });

  if (options.drop) {
    const { parentId, line } = options.drop;
    const target = parentId ? layout.get(parentId) : undefined;
    if (target) styleBox(slot("drop-box"), target, "absolute outline-2 outline-primary bg-primary/8");
    if (line) styleBox(slot("drop-line"), line, "absolute outline-[1.5px] outline-primary");
  }

  (options.guides ?? []).forEach((guide, index) => {
    const vertical = guide.axis === "x";
    const from = vertical ? worldToScreen(view, guide.at, guide.from) : worldToScreen(view, guide.from, guide.at);
    const length = `${(guide.to - guide.from) * view.zoom}px`;
    const line = slot(`guide:${index}`);
    setClass(line, "absolute bg-error");
    line.style.left = `${from.x}px`;
    line.style.top = `${from.y}px`;
    line.style.width = vertical ? "1px" : length;
    line.style.height = vertical ? length : "1px";
  });

  // Manually placed ruler guides span the viewport, with their coordinate on a small label.
  for (const guide of options.rulerGuides ?? []) {
    const vertical = guide.axis === "x";
    const line = slot(`ruler:${guide.id}`);
    setClass(line, `ruler-guide absolute pointer-events-auto bg-primary opacity-65 hover:opacity-100 ${vertical ? "cursor-ew-resize" : "cursor-ns-resize"}`);
    if (line.dataset.guideId !== guide.id) line.dataset.guideId = guide.id;
    const title = (vertical ? m.canvas_guide_vertical : m.canvas_guide_horizontal)({ at: Math.round(guide.at) });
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
    setClass(
      label,
      "absolute pointer-events-none z-2 py-0.5 px-1.25 rounded-sm bg-primary text-primary-content font-mono text-xs font-semibold leading-[1.2] tabular-nums shadow-pin",
    );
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
    const box = styleBox(
      slot(`focus:${stop.id}`),
      entry,
      `focus-ring absolute pointer-events-none border-2 border-solid border-primary rounded-lg bg-primary/10 ring-2 ring-primary/26 [&.field]:border-brand-sun [&.field]:bg-brand-sun/12 [&.link]:border-dashed ${stop.role}`,
    );
    box.dataset.focusIndex = String(stop.index);
    const s = worldToScreen(view, entry.x, entry.y);
    const badge = slot(`focus-label:${stop.id}`);
    setClass(
      badge,
      `focus-order absolute grid place-items-center min-w-4.5 h-4.5 py-0 px-1 rounded-xl bg-primary text-primary-content font-mono text-xs font-bold leading-none pointer-events-none shadow-pin [&.field]:bg-brand-sun [&.field]:text-brand-ink [&.link]:bg-base-100 [&.link]:text-primary [&.link]:ring [&.link]:shadow-[0_0_0_1px_var(--accent),var(--shadow-pin)] ${stop.role}`,
    );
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
    setClass(line, "measure-line absolute bg-[color:#d9480f] pointer-events-none");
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
    setClass(
      label,
      "measure-label absolute -translate-x-1/2 -translate-y-1/2 bg-[color:#d9480f] text-white text-xs font-semibold leading-none py-0.75 px-1.25 rounded-sm whitespace-nowrap pointer-events-none tabular-nums",
    );
    const text = `${measurement.label} px`;
    if (label.textContent !== text) label.textContent = text;
    label.style.left = `${(start.x + end.x) / 2}px`;
    label.style.top = `${(start.y + end.y) / 2}px`;
  });

  // Live x/y/w/h readout near the dragged layer.
  if (options.dragReadout) {
    const first = selected[0];
    const readout = slot("drag-readout");
    setClass(
      readout,
      "drag-readout absolute -translate-x-1/2 text-xs font-semibold leading-none py-0.75 px-1.25 rounded-sm whitespace-nowrap pointer-events-none tabular-nums -translate-y-full bg-base-content text-inverse",
    );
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
    setClass(box, "marquee absolute bg-primary/8 border border-primary");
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
      setClass(
        dot,
        "comment-pin absolute grid place-items-center size-5.5 rounded-[50%_50%_50%_var(--radius-sm)] bg-pin border-2 border-pin-ring shadow-pin -translate-x-1 -translate-y-4.5 cursor-pointer pointer-events-auto p-0 text-[color:#1b1b1a] text-xs font-bold leading-none select-none",
      );
      if (dot.type !== "button") dot.type = "button";
      dot.style.left = `${s.x}px`;
      dot.style.top = `${s.y}px`;
      const text = String(index + 1);
      if (dot.textContent !== text) dot.textContent = text;
      if (dot.dataset.commentId !== pin.id) dot.dataset.commentId = pin.id;
      const isOwn = pin.author === OWN_AUTHOR;
      const title = `${isOwn ? m.canvas_comment_you() : pin.author}: ${pin.text}`;
      if (dot.title !== title) dot.title = title;
      const label = isOwn ? m.canvas_comment_own({ number: index + 1 }) : m.canvas_comment_by({ number: index + 1, author: pin.author });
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
function renderTree(doc: DesignDoc, layout: Map<string, LayoutEntry>, options: RenderOptions, state: WorldState): void {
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
  const resolve = createColorResolver(doc);
  const roots = new Array<HTMLElement>(doc.root.length);
  for (let index = 0; index < doc.root.length; index += 1) {
    const node = doc.root[index];
    const view = untouched(node) ? state.views.get(node.id) : undefined;
    if (view) {
      markSubtree(node, state);
      roots[index] = view.wrapper;
    } else {
      roots[index] = renderNode(node, doc, layout, state, 0, 0, options, resolve);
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
  const { viewport, world } = refs;
  const state = worldState(world);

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

  renderTree(doc, layout, options, state);
  const transform = `translate(${view.panX}px, ${view.panY}px) scale(${view.zoom})`;
  if (state.transform !== transform) {
    world.style.setProperty("--zoom", String(view.zoom));
    world.style.transform = transform;
    state.transform = transform;
  }
  renderOverlay(refs, layout, view, options);
}
