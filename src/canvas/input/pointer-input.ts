// Mouse, pen and touch on the canvas: follows the pointers and runs the drag one of them began.

import type { Editor, Tool } from "../../core/editing/state.ts";
import { pointerPlace, screenPoint, screenToWorld } from "../coordinates.ts";
import type { Drag } from "../drags/drag.ts";
import { attachCanvasMenu, type MenuHooks } from "./menu-input.ts";
import { createDoubleClicks, press } from "./press.ts";
import { TOOL_USES } from "./tools.ts";
import { attachWheel, createPinch } from "./view-input.ts";

export interface PointerHooks extends MenuHooks {
  /** Show a screen (and state) on the canvas - used by links. */
  navigate(screen: string, state?: string): void;
}

export interface PointerInput {
  isDragging(): boolean;
  /** Puts everything back as it was before the drag. */
  cancelDrag(): void;
  /** While it is held down, dragging moves the view. */
  holdSpace(isHeld: boolean): void;
  /** Uses a tool in the middle of the view, as a click there would. */
  useInMiddle(tool: Tool): void;
}

/** Where a press starts to edit a text, its mousedown would move the focus out of the text again. */
function keepFocusOfEdit(editor: Editor, viewport: HTMLElement): void {
  const editedId = (): string | null => editor.editingId ?? editor.titleEditingId;
  let editedBefore: string | null = null;
  viewport.addEventListener("pointerdown", () => void (editedBefore = editedId()), true);
  viewport.addEventListener("mousedown", (event) => {
    if (editedId() !== null && editedId() !== editedBefore) event.preventDefault();
  });
}

export function attachPointerInput(editor: Editor, viewport: HTMLElement, hooks: PointerHooks): PointerInput {
  const pinch = createPinch(editor);
  const isDouble = createDoubleClicks();
  let drag: Drag | null = null;
  let isSpaceHeld = false;

  const clearHints = (): void => {
    editor.guides = [];
    editor.measurements = [];
    editor.dragReadout = null;
  };

  const cancelDrag = (): void => {
    drag?.cancel();
    drag = null;
    clearHints();
    editor.drop = null;
    editor.marquee = null;
  };

  keepFocusOfEdit(editor, viewport);

  viewport.addEventListener("pointerdown", (event) => {
    const place = pointerPlace(editor, viewport, event);
    if (pinch.press(event.pointerId, place.screen)) {
      cancelDrag();
      return;
    }
    const isDeep = event.ctrlKey || event.metaKey;
    const started = press({ ...place, isDeep, editor, viewport, event, isSpaceHeld, isDouble, navigate: hooks.navigate });
    if (started) drag = started;
  });
  window.addEventListener("pointermove", (event) => {
    if (!pinch.move(event.pointerId, () => screenPoint(viewport, event))) drag?.move(pointerPlace(editor, viewport, event), event);
  });
  window.addEventListener("pointerup", (event) => {
    pinch.release(event.pointerId);
    if (!drag) return;
    const finished = drag;
    drag = null;
    clearHints();
    finished.end();
  });
  window.addEventListener("pointercancel", (event) => {
    pinch.release(event.pointerId);
    cancelDrag();
    editor.emit();
  });

  attachWheel(editor, viewport);
  attachCanvasMenu(editor, viewport, hooks, cancelDrag);

  return {
    isDragging: () => drag !== null,
    cancelDrag,
    holdSpace(isHeld) {
      isSpaceHeld = isHeld;
      viewport.classList.toggle("can-pan", isHeld);
    },
    useInMiddle(tool) {
      const screen = { x: viewport.clientWidth / 2, y: viewport.clientHeight / 2 };
      const world = screenToWorld(editor.view, screen.x, screen.y);
      TOOL_USES[tool]?.(editor, { screen, world, isDeep: false })?.end();
    },
  };
}
