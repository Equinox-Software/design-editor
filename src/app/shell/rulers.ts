// The rulers at the canvas edges and the guides dragged out of them.

import { addRulerGuide, moveRulerGuide, removeRulerGuide } from "../../core/geometry/measurements.ts";
import type { Editor } from "../../core/editing/state.ts";
import type { Camera } from "./camera.ts";
import { $ } from "../base/page.ts";
import { m } from "../base/i18n.ts";

type Axis = "x" | "y";

const DOUBLE_TAP = { ms: 350, distance: 6 };
const GAP = 6;
const addLabel = (axis: Axis): string => (axis === "x" ? m.app_guide_add_x() : m.app_guide_add_y());
const moveLabel = (axis: Axis): string => (axis === "x" ? m.app_guide_move_x() : m.app_guide_move_y());

export interface Rulers {
  addGuide(axis: Axis): void;
  clearGuides(): void;
}

export function createRulers(editor: Editor, camera: Camera, overlay: HTMLElement): Rulers {
  /** Moves a guide with the pointer until it is released, as one step of the history. */
  const drag = (id: string, axis: Axis, label: string): void => {
    const move = (event: PointerEvent): void => {
      if (moveRulerGuide(editor.doc, id, camera.place(event)[axis])) editor.touchDoc();
    };
    const up = (): void => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      editor.commitHistory(label);
      editor.touchDoc();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const remove = (id: string): void =>
    editor.update((doc) => {
      removeRulerGuide(doc, id);
    }, m.app_guide_remove());

  const bindRuler = (ruler: HTMLElement, axis: Axis): void => {
    ruler.addEventListener("pointerdown", (event) => {
      if (editor.readOnly || event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      const label = addLabel(axis);
      editor.beginHistory(label);
      const guide = addRulerGuide(editor.doc, axis, camera.place(event)[axis]);
      editor.touchDoc();
      drag(guide.id, axis, label);
    });
  };
  bindRuler($("#ruler-top"), "y");
  bindRuler($("#ruler-left"), "x");

  /** Keeps the rulers at the edges of what the panels leave free of the canvas. */
  const place = (): void => {
    const { x, y, w } = camera.freeArea();
    // Not on the viewport: every layer would inherit them and be restyled.
    for (const { style } of [$("#ruler-top"), $("#ruler-left")]) {
      style.setProperty("--ruler-x", `${x + GAP}px`);
      style.setProperty("--ruler-y", `${y + GAP}px`);
      style.setProperty("--ruler-w", `${w - GAP * 2}px`);
    }
  };
  const observer = new ResizeObserver(place);
  for (const part of ["#viewport", "#topbar", "#left-panel", "#projects-panel", "#inspector"]) observer.observe($(part));

  const guideOf = (event: Event): string | undefined => (event.target as HTMLElement).closest?.<HTMLElement>(".ruler-guide")?.dataset.guideId;

  let lastTap: { id: string; time: number; x: number; y: number } | null = null;
  overlay.addEventListener("pointerdown", (event) => {
    if (editor.readOnly || event.button !== 0) return;
    const id = guideOf(event);
    const guide = id && editor.doc.guides?.find((entry) => entry.id === id);
    if (!guide) return;
    event.preventDefault();
    event.stopPropagation();
    const tap = { id: guide.id, time: performance.now(), x: event.clientX, y: event.clientY };
    const isDouble =
      lastTap?.id === tap.id && tap.time - lastTap.time < DOUBLE_TAP.ms && Math.hypot(tap.x - lastTap.x, tap.y - lastTap.y) < DOUBLE_TAP.distance;
    lastTap = isDouble ? null : tap;
    if (isDouble) return remove(guide.id);
    const label = moveLabel(guide.axis);
    editor.beginHistory(label);
    drag(guide.id, guide.axis, label);
  });
  overlay.addEventListener("dblclick", (event) => {
    const id = guideOf(event);
    if (editor.readOnly || !id) return;
    event.preventDefault();
    remove(id);
  });

  return {
    addGuide(axis) {
      const at = Math.round(camera.center()[axis]);
      editor.update((doc) => {
        addRulerGuide(doc, axis, at);
      }, addLabel(axis));
    },
    clearGuides: () =>
      editor.update((doc) => {
        delete doc.guides;
      }, m.app_guide_clear()),
  };
}
