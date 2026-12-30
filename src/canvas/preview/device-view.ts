// One screen drawn at one viewport, with its own links and scroll position.

import type { Look } from "../../core/components/looks.ts";
import type { DesignDoc, DesignNode } from "../../core/design/model.ts";
import { linksOf } from "../../core/flow/links.ts";
import { computeLayout, type LayoutEntry } from "../../core/geometry/layout.ts";
import { brokenLayers } from "../../core/geometry/width-fits.ts";
import type { CountLines } from "../../core/design/text-metrics.ts";
import { fitScreen, type Size, type ViewportPreset } from "../../core/geometry/viewport.ts";
import { m } from "../../paraglide/messages.js";
import { viewportName } from "../../ui/device-names.ts";
import { el } from "../../ui/dom.ts";
import { renderCanvas } from "../canvas.ts";
import type { Point } from "../coordinates.ts";
import { DESIGN_ONLY } from "../render-options.ts";

export interface DeviceView {
  element: HTMLElement;
  /** Draws the screen and returns the layers that do not fit. */
  draw(doc: DesignDoc, frame: DesignNode, viewport: ViewportPreset, scale: number, titled: boolean): string[];
}

/** A link was used, at a point of the window. */
export type Follow = (node: DesignNode, at: Point) => void;

interface Shown {
  doc: DesignDoc;
  layout: Map<string, LayoutEntry>;
  scale: number;
  frameId: string;
}

export function sizeIn(frame: DesignNode, viewport: ViewportPreset): Size {
  return viewport.size ?? { w: frame.w, h: frame.h };
}

/**
 * The layer whose link a click at a point triggers. A label drawn over a button is often
 * its sibling, so unlinked text and icons let the click through; other filled
 * layers cover what is below them.
 */
export function linkAt(doc: DesignDoc, layout: Map<string, LayoutEntry>, x: number, y: number): DesignNode | null {
  let found: DesignNode | null = null;
  const visit = (nodes: DesignNode[], inherited: DesignNode | null): void => {
    for (const node of nodes) {
      const entry = layout.get(node.id);
      if (!node.visible || !entry) continue;
      if (x < entry.x || x > entry.x + entry.w || y < entry.y || y > entry.y + entry.h) continue;
      const link = linksOf(node).length > 0 ? node : inherited;
      const covers = node.type !== "text" && node.type !== "icon" && node.fill !== "none";
      if (link || covers) found = link;
      visit(node.children, link);
    }
  };
  visit(doc.root, null);
  return found;
}

function setSize(element: HTMLElement, { w, h }: Size, scale: number): void {
  element.style.width = `${w * scale}px`;
  element.style.height = `${h * scale}px`;
}

function attachLinks(page: HTMLElement, shown: () => Shown | null, follow: Follow): void {
  const linkUnder = (event: MouseEvent): DesignNode | null => {
    const now = shown();
    if (!now) return null;
    const box = page.getBoundingClientRect();
    return linkAt(now.doc, now.layout, (event.clientX - box.left) / now.scale, (event.clientY - box.top) / now.scale);
  };
  page.addEventListener("click", (event) => {
    const link = linkUnder(event);
    if (link) follow(link, { x: event.clientX, y: event.clientY });
  });
  page.addEventListener("pointermove", (event) => {
    page.style.cursor = linkUnder(event) ? "pointer" : "";
  });
  page.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    const target = event.target as HTMLElement;
    const { id } = target.dataset;
    const node = id ? shown()?.layout.get(id)?.node : undefined;
    if (!node || linksOf(node).length === 0) return;
    const box = target.getBoundingClientRect();
    follow(node, { x: box.left, y: box.bottom });
  });
}

function makeLinksReachable(world: HTMLElement): void {
  for (const layer of world.querySelectorAll<HTMLElement>("[data-link]")) {
    layer.tabIndex = 0;
    layer.setAttribute("role", "link");
  }
}

export function createDeviceView(follow: Follow, lines: CountLines, look: () => Look): DeviceView {
  const element = el("figure", "flex-none self-center-safe m-0");
  const caption = el("figcaption", "h-6 text-sm text-muted whitespace-nowrap");
  const device = el(
    "div",
    "preview-device overflow-x-hidden overflow-y-auto [scrollbar-width:none] bg-base-100 shadow-[0_0_0_1px_var(--border),var(--shadow-island)] [#preview.preview-dark_&]:bg-[color:#111216]",
  );
  const page = el("div", "relative overflow-hidden");
  const world = el("div", "preview-world absolute inset-0 origin-top-left [&_.node[data-jf]]:after:hidden!");
  page.appendChild(world);
  device.appendChild(page);
  element.append(caption, device);
  const refs = { viewport: page, world, overlay: el("div") };
  let shown: Shown | null = null;
  attachLinks(page, () => shown, follow);

  return {
    element,
    draw(doc, frame, viewport, scale, titled) {
      const size = sizeIn(frame, viewport);
      const screen = fitScreen(frame, viewport, lines);
      const broken = brokenLayers(frame, screen);
      const cutOff = broken.length > 0 ? ` · ${m.preview_cut_off({ count: broken.length })}` : "";
      caption.textContent = `${m.preview_caption({ label: viewportName(viewport), w: size.w, h: size.h })}${cutOff}`;
      caption.classList.toggle("hidden", !titled);
      setSize(device, size, scale);
      device.style.borderRadius = `${screen.radius * scale}px`;
      setSize(page, screen, scale);

      const pageDoc: DesignDoc = { ...doc, root: [screen] };
      const layout = computeLayout(pageDoc);
      renderCanvas(refs, pageDoc, layout, { zoom: scale, panX: 0, panY: 0 }, { ...DESIGN_ONLY, look: look() });
      makeLinksReachable(world);
      if (shown?.frameId !== frame.id) device.scrollTop = 0;
      shown = { doc: pageDoc, layout, scale, frameId: frame.id };
      return broken;
    },
  };
}
