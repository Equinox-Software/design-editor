// Dragging rows of the layers panel to reorder layers and move them between frames.

import type { Toast } from "../../ui/alert.ts";
import type { Editor } from "../../core/editing/state.ts";
import { canDrag, layerDropAt, type LayerDrop, type ListedLayer } from "../../core/editing/layer-drop.ts";
import { moveInto, topMostIds } from "../../core/editing/structure.ts";
import { m } from "../../paraglide/messages.js";

export interface LayerDragHooks {
  /** The rows as listed, from top to bottom. */
  rows(): ListedLayer[];
  /** Opens a collapsed layer the pointer rests on. */
  expand(id: string): void;
  toast: Toast;
}

const START_DISTANCE = 4;
const INDENT = 13;
const OPEN_DELAY = 600;
const SCROLL_ZONE = 28;

export function attachLayerDrag(editor: Editor, list: HTMLElement, hooks: LayerDragHooks): void {
  let pressed: { id: string; x: number; y: number; pointerId: number } | null = null;
  let moving: string[] = [];
  let drop: LayerDrop | null = null;
  let last = { x: 0, y: 0 };
  let resting: { id: string; since: number } | null = null;
  let frame = 0;
  let marked: HTMLElement | null = null;

  const rowElement = (id: string): HTMLElement | null => list.querySelector(`.layer-row[data-id="${CSS.escape(id)}"]`);

  const mark = (): void => {
    if (marked) {
      delete marked.dataset.drop;
      marked = null;
    }
    if (!drop) return;
    marked = rowElement(drop.rowId);
    if (!marked) return;
    marked.dataset.drop = drop.side;
    marked.style.setProperty("--drop-indent", `${5 + drop.depth * INDENT}px`);
  };

  const update = (): void => {
    const box = list.getBoundingClientRect();
    const under = document
      .elementFromPoint(box.left + box.width / 2, Math.min(box.bottom - 2, Math.max(box.top + 2, last.y)))
      ?.closest<HTMLElement>(".layer-row");
    const rows = hooks.rows();
    const index = under && list.contains(under) ? rows.findIndex((row) => row.id === under.dataset.id) : -1;
    drop = null;
    if (index >= 0 && last.x > box.left - 40 && last.x < box.right + 40) {
      const row = under!.getBoundingClientRect();
      drop = layerDropAt(editor.doc, rows, index, (last.y - row.top) / row.height, Math.floor((last.x - box.left - 5) / INDENT), moving);
      const id = rows[index].id;
      if (resting?.id !== id) resting = { id, since: performance.now() };
      else if (!rows[index].isOpen && drop?.side === "inside" && performance.now() - resting.since > OPEN_DELAY) hooks.expand(id);
    }
    mark();
  };

  const tick = (): void => {
    const box = list.getBoundingClientRect();
    const up = box.top + SCROLL_ZONE - last.y;
    const down = last.y - (box.bottom - SCROLL_ZONE);
    if (up > 0) list.scrollTop -= Math.min(16, up / 2);
    else if (down > 0) list.scrollTop += Math.min(16, down / 2);
    update();
    frame = requestAnimationFrame(tick);
  };

  const start = (): void => {
    const { id } = pressed!;
    if (!editor.selection.has(id)) editor.select([id]);
    moving = topMostIds(editor.doc, editor.selection);
    if (!moving.every((entry) => canDrag(editor.doc, entry))) {
      hooks.toast(m.canvas_copy_follows(), "warning");
      stop();
      return;
    }
    list.setPointerCapture?.(pressed!.pointerId);
    list.classList.add("is-dragging");
    for (const entry of moving) rowElement(entry)?.classList.add("dragged");
    frame = requestAnimationFrame(tick);
  };

  const stop = (): void => {
    cancelAnimationFrame(frame);
    drop = null;
    mark();
    list.classList.remove("is-dragging");
    for (const row of list.querySelectorAll(".dragged")) row.classList.remove("dragged");
    pressed = null;
    moving = [];
    resting = null;
  };

  list.addEventListener("pointerdown", (event) => {
    const target = event.target as HTMLElement;
    const id = target.closest<HTMLElement>(".layer-row")?.dataset.id;
    // Touch scrolls the list.
    if (!id || event.button !== 0 || event.pointerType === "touch" || target.closest("button, input")) return;
    pressed = { id, x: event.clientX, y: event.clientY, pointerId: event.pointerId };
  });
  list.addEventListener("pointermove", (event) => {
    if (!pressed) return;
    last = { x: event.clientX, y: event.clientY };
    if (moving.length === 0 && Math.hypot(last.x - pressed.x, last.y - pressed.y) >= START_DISTANCE) start();
  });
  list.addEventListener("pointerup", (event) => {
    if (moving.length === 0) {
      pressed = null;
      return;
    }
    last = { x: event.clientX, y: event.clientY };
    update();
    const place = drop;
    const ids = moving;
    stop();
    if (place) editor.update((doc) => moveInto(doc, ids, { parentId: place.parentId, index: place.index }));
  });
  list.addEventListener("pointercancel", stop);
  window.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape" || moving.length === 0) return;
      event.stopPropagation();
      stop();
    },
    { capture: true },
  );
}
