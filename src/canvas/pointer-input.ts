// Mouse, pen and touch on the canvas: selecting, dragging, panning and zooming.

import type { DesignNode } from "../core/design/model.ts";
import type { Editor, Tool } from "../core/editing/state.ts";
import { toggleReference } from "../core/flow/tracking.ts";
import { zoomAt } from "./actions.ts";
import { attachContextMenu } from "../ui/context-menu.ts";
import { screenToWorld, worldToScreen } from "./canvas.ts";
import { startMarquee } from "./drags/area.ts";
import { type Corner, startCrop } from "./drags/crop.ts";
import type { Drag } from "./drags/drag.ts";
import { startMove } from "./drags/move.ts";
import { startPan } from "./drags/pan.ts";
import { startResize } from "./drags/resize.ts";
import { pickLayer } from "./pick-layer.ts";
import { type Point, pointerPlace, screenPoint } from "./pointer.ts";
import { enterTextEdit, enterTitleEdit } from "./text-editing.ts";
import { addText, layerAt, layersAt, type Press, TOOL_USES } from "./tools.ts";
import { findNode } from "../core/design/tree.ts";
import { linkOf } from "../core/flow/links.ts";

/** What a menu of the canvas was opened on. */
export interface MenuContext {
  world: Point;
  /** All layers there, the topmost first. */
  under: string[];
}

export interface PointerHooks {
  /** Opens the menu for the selection at a point of the window. */
  contextMenu(x: number, y: number, at?: MenuContext): void;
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

const DOUBLE_CLICK_TIME = 350;
const DOUBLE_CLICK_DISTANCE = 6;

const distanceOf = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);
const middleOf = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** Holds nothing of its own, so there is room for a text. */
const isPlainShape = (node: DesignNode): boolean =>
  ["frame", "rect", "ellipse"].includes(node.type) && !node.image && !node.jsonforms && (!node.component || node.component === "none");

export function attachPointerInput(editor: Editor, viewport: HTMLElement, hooks: PointerHooks): PointerInput {
  let drag: Drag | null = null;
  let isSpaceHeld = false;
  let lastPress: { time: number; at: Point } | null = null;
  // Touch: two fingers pinch-zoom and pan; the pointers are tracked for that.
  const pointers = new Map<number, Point>();
  let pinch: { distance: number; zoom: number; world: Point } | null = null;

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

  const startPinch = (): void => {
    const [a, b] = [...pointers.values()];
    const middle = middleOf(a, b);
    pinch = { distance: distanceOf(a, b), zoom: editor.view.zoom, world: screenToWorld(editor.view, middle.x, middle.y) };
  };

  const movePinch = ({ distance, zoom: before, world }: NonNullable<typeof pinch>): void => {
    const [a, b] = [...pointers.values()];
    const middle = middleOf(a, b);
    const zoom = Math.min(4, Math.max(0.05, before * (distance > 0 ? distanceOf(a, b) / distance : 1)));
    Object.assign(editor.view, { zoom, panX: middle.x - world.x * zoom, panY: middle.y - world.y * zoom });
    editor.emit();
  };

  /**
   * Double clicks are detected here instead of via the dblclick event: the
   * world DOM is rebuilt on selection, so the browser never sees two clicks
   * on the same element.
   */
  const isDoubleClick = (at: Point): boolean => {
    const time = performance.now();
    const isSecond = lastPress !== null && time - lastPress.time < DOUBLE_CLICK_TIME && distanceOf(at, lastPress.at) < DOUBLE_CLICK_DISTANCE;
    lastPress = { time, at };
    return isSecond;
  };

  /** Handles of the selection lie above the layers and come first. */
  const pressHandle = (event: PointerEvent, world: Point): boolean => {
    const target = event.target as HTMLElement;
    const crop = target.closest?.<HTMLElement>(".crop-handle");
    if (crop?.dataset.cropHandle && crop.dataset.id) {
      event.preventDefault();
      drag = startCrop(editor, crop.dataset.id, crop.dataset.cropHandle as Corner);
      return true;
    }
    if (editor.cropId) {
      editor.cropId = null;
      editor.emit();
    }
    const handle = target.closest?.<HTMLElement>(".handle");
    if (editor.tool !== "select" || !handle?.dataset.handle || !handle.dataset.id) return false;
    if (findNode(editor.doc.root, handle.dataset.id)?.locked) return false;
    drag = startResize(editor, world, handle.dataset.handle, handle.dataset.id);
    return true;
  };

  /** Frame titles are real DOM above the frame: a double click renames inline. */
  const pressTitle = (event: PointerEvent, isDouble: boolean): boolean => {
    if (editor.tool !== "select") return false;
    const id = (event.target as HTMLElement).closest?.(".frame-title")?.closest<HTMLElement>(".node")?.dataset.id;
    if (!id) return false;
    if (!editor.selection.has(id)) editor.select([id]);
    if (isDouble) enterTitleEdit(editor, id);
    return true;
  };

  /** Says of the pressed layer, or of the screen whose title is pressed, that it covers a requirement, or no longer. */
  const linkLayer = (event: PointerEvent, world: Point): void => {
    const titled = (event.target as HTMLElement).closest?.(".frame-title")?.closest<HTMLElement>(".node")?.dataset.id;
    const id = titled ?? pickLayer(editor, layerAt(editor, world), event.ctrlKey || event.metaKey)?.node.id;
    if (id === undefined) return;
    editor.update((doc) => {
      const node = findNode(doc.root, id);
      if (node) toggleReference([node], editor.linking!);
    });
  };

  /** Edits a text, follows a link, or writes into an empty place; false when there is nothing of that. */
  const pressTwice = ({ world }: Press): boolean => {
    const node = layerAt(editor, world)?.node;
    if (node?.type === "text") {
      enterTextEdit(editor, node.id);
      return true;
    }
    const link = node && linkOf(node);
    if (link) {
      hooks.navigate(link.screen, link.state);
      return true;
    }
    if ((node && !isPlainShape(node)) || editor.tool !== "select") return false;
    addText(editor, world);
    return true;
  };

  const pressLayer = (press: Press, extendsSelection: boolean): void => {
    const hit = pickLayer(editor, layerAt(editor, press.world), press.isDeep);
    if (!hit) {
      if (!extendsSelection) editor.clearSelection();
      drag = startMarquee(editor, press.screen, extendsSelection ? editor.selectedIds() : []);
      return;
    }
    const { id } = hit.node;
    if (extendsSelection) editor.toggleSelect(id);
    else if (!editor.selection.has(id)) editor.select([id]);
    drag = startMove(editor, press.world, id, extendsSelection);
  };

  const editedId = (): string | null => editor.editingId ?? editor.titleEditingId;
  let editedBefore: string | null = null;
  viewport.addEventListener("pointerdown", () => void (editedBefore = editedId()), true);
  // Where a press started an edit, its mousedown would move the focus out of the text again.
  viewport.addEventListener("mousedown", (event) => {
    if (editedId() !== null && editedId() !== editedBefore) event.preventDefault();
  });

  viewport.addEventListener("pointerdown", (event) => {
    const { screen, world } = pointerPlace(editor, viewport, event);
    pointers.set(event.pointerId, screen);
    if (pointers.size === 2) {
      // A second finger starts a pinch: the drag the first one began is dropped.
      startPinch();
      cancelDrag();
      return;
    }
    if (event.button === 1 || (event.button === 0 && (isSpaceHeld || editor.tool === "hand"))) {
      event.preventDefault();
      drag = startPan(editor, viewport, screen);
      return;
    }
    if (event.button !== 0) return;
    if (editor.readOnly) {
      if (!(event.target as HTMLElement).closest?.(".comment-pin")) drag = startPan(editor, viewport, screen);
      return;
    }
    if (editor.linking !== null) {
      linkLayer(event, world);
      return;
    }
    if (pressHandle(event, world)) return;

    const isDouble = isDoubleClick(screen);
    if (pressTitle(event, isDouble)) return;
    const press: Press = { screen, world, isDeep: event.ctrlKey || event.metaKey };
    const use = TOOL_USES[editor.tool];
    if (use) drag = use(editor, press) ?? null;
    else if (!isDouble || !pressTwice(press)) pressLayer(press, event.shiftKey);
  });

  window.addEventListener("pointermove", (event) => {
    if (pointers.has(event.pointerId)) pointers.set(event.pointerId, screenPoint(viewport, event));
    if (pinch && pointers.size >= 2) movePinch(pinch);
    else drag?.move(pointerPlace(editor, viewport, event), event);
  });

  const forget = (event: PointerEvent): void => {
    pointers.delete(event.pointerId);
    if (pointers.size < 2) pinch = null;
  };
  window.addEventListener("pointerup", (event) => {
    forget(event);
    if (!drag) return;
    const finished = drag;
    drag = null;
    clearHints();
    finished.end();
  });
  window.addEventListener("pointercancel", (event) => {
    forget(event);
    cancelDrag();
    editor.emit();
  });

  viewport.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      if (event.ctrlKey || event.metaKey) {
        const { x, y } = screenPoint(viewport, event);
        zoomAt(editor, Math.exp(-event.deltaY * 0.0025), x, y);
        return;
      }
      editor.view.panX -= event.deltaX;
      editor.view.panY -= event.deltaY;
      editor.emit();
    },
    { passive: false },
  );

  attachContextMenu(viewport, (place) => {
    cancelDrag();
    if (editor.readOnly) return;
    if (place) {
      const { world } = pointerPlace(editor, viewport, place);
      const hit = pickLayer(editor, layerAt(editor, world));
      if (!hit) editor.clearSelection();
      else if (!editor.selection.has(hit.node.id)) editor.select([hit.node.id]);
      hooks.contextMenu(place.clientX, place.clientY, { world, under: layersAt(editor, world) });
      return;
    }
    const entry = editor.layout().get(editor.selectedIds()[0]);
    const { left, top, width, height } = viewport.getBoundingClientRect();
    const at = entry ? worldToScreen(editor.view, entry.x + entry.node.w / 2, entry.y + entry.node.h / 2) : { x: width / 2, y: height / 2 };
    hooks.contextMenu(left + at.x, top + at.y);
  });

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
      const started = TOOL_USES[tool]?.(editor, { screen, world, isDeep: false });
      if (started) started.end();
    },
  };
}
