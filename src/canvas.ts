// DOM renderer for the infinite canvas: draws the document tree in world
// space and the selection/hover/marquee chrome in screen space.

import type { DesignDoc, DesignNode } from "./model.ts";
import { resolveColor } from "./model.ts";
import type { LayoutEntry } from "./layout.ts";

export interface View {
  zoom: number;
  panX: number;
  panY: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CommentPin {
  id: string;
  x: number;
  y: number;
  text: string;
  resolved: boolean;
  author: string;
}

export interface RenderOptions {
  selection: string[];
  hoverId: string | null;
  marquee: Rect | null;
  /** Text node currently being edited by the user - its DOM is left alone. */
  editingId: string | null;
  comments: CommentPin[];
  showComments: boolean;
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
  if (node.border) {
    style.boxShadow = `inset 0 0 0 ${node.border.width}px ${resolveColor(doc, node.border.color)}`;
  }
}

function renderNode(node: DesignNode, doc: DesignDoc, layout: Map<string, LayoutEntry>, parent: HTMLElement, parentX: number, parentY: number, options: RenderOptions): void {
  if (!node.visible) return;
  const entry = layout.get(node.id);
  if (!entry) return;

  const wrapper = el("div", `node node-${node.type}`);
  wrapper.dataset.id = node.id;
  applyBoxStyle(wrapper.style, node, doc, entry.x - parentX, entry.y - parentY, entry.w, entry.h);

  if (node.type === "text") {
    wrapper.textContent = node.text;
    wrapper.style.fontSize = `${node.fontSize}px`;
    wrapper.style.fontWeight = String(node.fontWeight);
    wrapper.style.color = resolveColor(doc, node.textColor);
    wrapper.style.textAlign = node.align;
    if (options.editingId === node.id) {
      wrapper.contentEditable = "true";
      wrapper.classList.add("editing");
    }
  } else if (node.type === "frame") {
    wrapper.classList.add("node-frame");
    const title = el("span", "frame-title");
    title.textContent = node.name;
    wrapper.appendChild(title);
    const content = el("div", "frame-content");
    applyBoxStyle(content.style, node, doc, 0, 0, entry.w, entry.h);
    content.style.position = "absolute";
    content.style.overflow = "hidden";
    wrapper.appendChild(content);
    for (const child of node.children) {
      renderNode(child, doc, layout, content, entry.x, entry.y, options);
    }
  }

  if (node.children.length > 0 && node.type !== "frame") {
    for (const child of node.children) {
      renderNode(child, doc, layout, wrapper, entry.x, entry.y, options);
    }
  }

  parent.appendChild(wrapper);
}

const HANDLES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"] as const;

export function renderCanvas(refs: CanvasRefs, doc: DesignDoc, layout: Map<string, LayoutEntry>, view: View, options: RenderOptions): void {
  const { world, overlay, viewport } = refs;

  // Dot grid follows pan and zoom.
  const step = 24 * view.zoom;
  viewport.style.backgroundSize = `${step}px ${step}px`;
  viewport.style.backgroundPosition = `${view.panX}px ${view.panY}px`;

  // While a text layer is being edited the world DOM is left alone, so the
  // contenteditable element keeps focus; only chrome and transform update.
  // A brand-new editing target is not in the DOM yet, so it still gets built.
  const editingElement = options.editingId ? world.querySelector(`[data-id="${options.editingId}"]`) : null;
  if (!editingElement) {
    world.replaceChildren();
    const worldInner = el("div", "world-inner");
    for (const node of doc.root) renderNode(node, doc, layout, worldInner, 0, 0, options);
    world.appendChild(worldInner);
  }
  world.style.transform = `translate(${view.panX}px, ${view.panY}px) scale(${view.zoom})`;

  overlay.replaceChildren();

  // Hover outline.
  if (options.hoverId && !options.selection.includes(options.hoverId)) {
    const entry = layout.get(options.hoverId);
    if (entry) {
      const s = worldToScreen(view, entry.x, entry.y);
      const box = el("div", "hover-box");
      Object.assign(box.style, { left: `${s.x}px`, top: `${s.y}px`, width: `${entry.w * view.zoom}px`, height: `${entry.h * view.zoom}px` });
      overlay.appendChild(box);
    }
  }

  // Selection: one outlined box per node, handles only for a single selection.
  const selected = options.selection.map((id) => layout.get(id)).filter((entry): entry is LayoutEntry => Boolean(entry));
  for (const entry of selected) {
    const s = worldToScreen(view, entry.x, entry.y);
    const box = el("div", "sel-box");
    Object.assign(box.style, { left: `${s.x}px`, top: `${s.y}px`, width: `${entry.w * view.zoom}px`, height: `${entry.h * view.zoom}px` });
    overlay.appendChild(box);
  }
  if (selected.length === 1 && !options.editingId) {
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

  // Marquee rectangle.
  if (options.marquee) {
    const m = options.marquee;
    const box = el("div", "marquee");
    Object.assign(box.style, { left: `${m.x}px`, top: `${m.y}px`, width: `${m.w}px`, height: `${m.h}px` });
    overlay.appendChild(box);
  }

  // Comment pins in screen space.
  if (options.showComments) {
    for (const pin of options.comments) {
      if (pin.resolved) continue;
      const s = worldToScreen(view, pin.x, pin.y);
      const dot = el("div", "comment-pin");
      dot.style.left = `${s.x}px`;
      dot.style.top = `${s.y}px`;
      dot.title = `${pin.author}: ${pin.text}`;
      overlay.appendChild(dot);
    }
  }
}

/** Fit the whole document into the viewport with padding. */
export function fitView(doc: DesignDoc, layout: Map<string, LayoutEntry>, viewportW: number, viewportH: number): View {
  let minX = 0;
  let minY = 0;
  let maxX = 0;
  let maxY = 0;
  let first = true;
  for (const entry of layout.values()) {
    if (first) {
      minX = entry.x;
      minY = entry.y;
      maxX = entry.x + entry.w;
      maxY = entry.y + entry.h;
      first = false;
    } else {
      minX = Math.min(minX, entry.x);
      minY = Math.min(minY, entry.y);
      maxX = Math.max(maxX, entry.x + entry.w);
      maxY = Math.max(maxY, entry.y + entry.h);
    }
  }
  if (first || doc.root.length === 0) return { zoom: 1, panX: 48, panY: 48 };
  const pad = 80;
  const zoom = Math.min((viewportW - pad * 2) / (maxX - minX), (viewportH - pad * 2) / (maxY - minY), 1.5);
  const clamped = Math.max(0.05, zoom);
  return {
    zoom: clamped,
    panX: (viewportW - (maxX - minX) * clamped) / 2 - minX * clamped,
    panY: (viewportH - (maxY - minY) * clamped) / 2 - minY * clamped,
  };
}
