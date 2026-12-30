// Draws a design on the infinite canvas: the layers in world space, and what
// the editor shows around them, such as the selection, in screen space.

import type { DesignDoc } from "../core/design/model.ts";
import type { LayoutEntry } from "../core/geometry/layout.ts";
import type { View } from "../core/geometry/camera.ts";
import { LayerTree } from "./layers/tree.ts";
import { Overlay } from "./overlay/overlay.ts";
import type { RenderOptions } from "./render-options.ts";

export interface CanvasRefs {
  viewport: HTMLElement;
  world: HTMLElement;
  overlay: HTMLElement;
}

/** Distance of the grid dots at full size; it doubles when they would come too close. */
const GRID = 24;

class Canvas {
  private readonly refs: CanvasRefs;
  private readonly layers: LayerTree;
  private readonly overlay: Overlay;
  private gridSize = "";
  private gridPosition = "";
  private transform = "";

  constructor(refs: CanvasRefs) {
    this.refs = refs;
    this.layers = new LayerTree(refs.world);
    this.overlay = new Overlay(refs.overlay);
  }

  render(doc: DesignDoc, layout: Map<string, LayoutEntry>, view: View, options: RenderOptions): void {
    this.placeGrid(view);
    this.layers.render(doc, layout, options);
    this.placeWorld(view);
    this.overlay.render(layout, view, options);
  }

  private placeGrid(view: View): void {
    const { style } = this.refs.viewport;
    const step = GRID * view.zoom * 2 ** Math.max(0, Math.ceil(Math.log2(0.5 / view.zoom)));
    const size = `${step}px ${step}px`;
    if (this.gridSize !== size) {
      style.backgroundSize = size;
      this.gridSize = size;
    }
    const position = `${view.panX}px ${view.panY}px`;
    if (this.gridPosition !== position) {
      style.backgroundPosition = position;
      this.gridPosition = position;
    }
  }

  private placeWorld(view: View): void {
    const { style } = this.refs.world;
    const transform = `translate(${view.panX}px, ${view.panY}px) scale(${view.zoom})`;
    if (this.transform === transform) return;
    style.setProperty("--zoom", String(view.zoom));
    style.transform = transform;
    this.transform = transform;
  }
}

/** Each canvas by the element of its world, so that a render finds what the last one drew. */
const CANVASES = new WeakMap<HTMLElement, Canvas>();

export function renderCanvas(refs: CanvasRefs, doc: DesignDoc, layout: Map<string, LayoutEntry>, view: View, options: RenderOptions): void {
  let canvas = CANVASES.get(refs.world);
  if (!canvas) {
    canvas = new Canvas(refs);
    CANVASES.set(refs.world, canvas);
  }
  canvas.render(doc, layout, view, options);
}
