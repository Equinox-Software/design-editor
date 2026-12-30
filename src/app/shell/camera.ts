// Where the canvas looks: fitting, centering and turning window positions into places in the design.

import { screenToWorld } from "../../canvas/coordinates.ts";
import { zoomAt } from "../../canvas/actions.ts";
import { boxOf } from "../../core/geometry/snap.ts";
import type { Editor } from "../../core/editing/state.ts";
import { $, isShown } from "../base/page.ts";
import { fitBounds } from "../../core/geometry/camera.ts";
import type { Bounds } from "../../core/geometry/box.ts";

interface Point {
  x: number;
  y: number;
}

export interface Camera {
  /** The part of the canvas no panel covers. */
  freeArea(): Bounds;
  /** The middle of the canvas, in the design. */
  center(): Point;
  /** The middle of the free canvas area, in the design. */
  freeCenter(): Point;
  /** Where in the design an event happened. */
  place(event: { clientX: number; clientY: number }): Point;
  fitDesign(): void;
  fitSelection(): void;
  /** Moves a layer to the middle of the free area; the caller paints. */
  centerOn(id: string): void;
  zoomIn(): void;
  zoomOut(): void;
}

const FIT_MARGIN = 28;
const DRAWERS = "(max-width: 1180px)";
const NO_INSPECTOR = "(max-width: 900px)";

export function createCamera(editor: Editor, viewport: HTMLElement): Camera {
  const leftPanel = $("#left-panel");
  const projectsPanel = $("#projects-panel");
  const inspector = $("#inspector");
  const topbar = $("#topbar");

  const freeArea = (): Bounds => {
    const stageBox = viewport.getBoundingClientRect();
    const left = (isShown(projectsPanel) ? projectsPanel : leftPanel).getBoundingClientRect();
    const right = inspector.getBoundingClientRect();
    const x = !matchMedia(DRAWERS).matches && left.width > 0 ? left.right - stageBox.left : 0;
    const end = !matchMedia(NO_INSPECTOR).matches && right.width > 0 ? right.left - stageBox.left : stageBox.width;
    const y = topbar.getBoundingClientRect().bottom - stageBox.top;
    return { x, y, w: Math.max(80, end - x), h: Math.max(80, stageBox.height - y - 60) };
  };

  const zoomTo = (bounds: Bounds | null, maxZoom: number): void => {
    if (!bounds) return;
    const area = freeArea();
    const view = fitBounds(bounds, area.w, area.h, FIT_MARGIN, maxZoom);
    Object.assign(editor.view, { zoom: view.zoom, panX: view.panX + area.x, panY: view.panY + area.y });
    editor.emit();
  };

  const zoomBy = (factor: number): void => zoomAt(editor, factor, viewport.clientWidth / 2, viewport.clientHeight / 2);

  return {
    freeArea,
    center() {
      const rect = viewport.getBoundingClientRect();
      return screenToWorld(editor.view, (viewport.clientWidth || rect.width || 800) / 2, (viewport.clientHeight || rect.height || 600) / 2);
    },
    freeCenter() {
      const area = freeArea();
      return screenToWorld(editor.view, area.x + area.w / 2, area.y + area.h / 2);
    },
    place(event) {
      const rect = viewport.getBoundingClientRect();
      return screenToWorld(editor.view, event.clientX - rect.left, event.clientY - rect.top);
    },
    fitDesign: () => zoomTo(boxOf(editor.layout(), [...editor.layout().keys()]), 1.5),
    fitSelection: () => zoomTo(boxOf(editor.layout(), editor.selectedIds()), 2),
    centerOn(id) {
      const entry = editor.layout().get(id);
      if (!entry) return;
      const area = freeArea();
      editor.view.panX = area.x + area.w / 2 - (entry.x + entry.w / 2) * editor.view.zoom;
      editor.view.panY = area.y + area.h / 2 - (entry.y + entry.h / 2) * editor.view.zoom;
    },
    zoomIn: () => zoomBy(1.25),
    zoomOut: () => zoomBy(0.8),
  };
}
