// What a press on the canvas means. It depends on the tool and on what lies
// under the pointer: the first answer of `press` counts.

import type { DesignNode } from "../../core/design/model.ts";
import { findNode } from "../../core/design/tree.ts";
import type { Editor } from "../../core/editing/state.ts";
import { linkOf } from "../../core/flow/links.ts";
import { toggleReference } from "../../core/flow/tracking.ts";
import type { Point } from "../coordinates.ts";
import { startMarquee } from "../drags/area.ts";
import { type Corner, startCrop } from "../drags/crop.ts";
import type { Drag } from "../drags/drag.ts";
import { startMove } from "../drags/move.ts";
import { startPan } from "../drags/pan.ts";
import { startResize } from "../drags/resize.ts";
import { enterTextEdit, enterTitleEdit } from "../editing/text-editing.ts";
import { pickLayer } from "./pick-layer.ts";
import { addText, layerAt, type Press, TOOL_USES } from "./tools.ts";

export interface PressContext extends Press {
  editor: Editor;
  viewport: HTMLElement;
  event: PointerEvent;
  isSpaceHeld: boolean;
  /** Counts the press, so it is asked once. */
  isDouble(at: Point): boolean;
  navigate(screen: string, state?: string): void;
}

/** The drag a press starts, if it starts one; undefined when the press means something else. */
type Answer = Drag | null | undefined;

/** Finds the element of the canvas that was pressed. */
const pressedElement = (event: PointerEvent, selector: string): HTMLElement | null | undefined =>
  (event.target as HTMLElement).closest?.<HTMLElement>(selector);

const titledFrame = (event: PointerEvent): string | undefined => pressedElement(event, ".frame-title")?.closest<HTMLElement>(".node")?.dataset.id;

/** Holds nothing of its own, so there is room for a text. */
const isPlainShape = (node: DesignNode): boolean =>
  ["frame", "rect", "ellipse"].includes(node.type) && !node.image && !node.jsonforms && (!node.component || node.component === "none");

function pressView({ editor, viewport, event, screen, isSpaceHeld }: PressContext): Answer {
  if (event.button === 1 || (event.button === 0 && (isSpaceHeld || editor.tool === "hand"))) {
    event.preventDefault();
    return startPan(editor, viewport, screen);
  }
  if (event.button !== 0) return null;
  if (!editor.readOnly) return undefined;
  return pressedElement(event, ".comment-pin") ? null : startPan(editor, viewport, screen);
}

/** Says of the pressed layer, or of the screen whose title is pressed, that it covers a requirement, or no longer. */
function pressToTrack({ editor, event, world, isDeep }: PressContext): Answer {
  const { linking } = editor;
  if (linking === null) return undefined;
  const id = titledFrame(event) ?? pickLayer(editor, layerAt(editor, world), isDeep)?.node.id;
  if (id === undefined) return null;
  editor.update((doc) => {
    const node = findNode(doc.root, id);
    if (node) toggleReference([node], linking);
  });
  return null;
}

/** Handles of the selection lie above the layers and come first. */
function pressHandle({ editor, event, world }: PressContext): Answer {
  const crop = pressedElement(event, ".crop-handle");
  if (crop?.dataset.cropHandle && crop.dataset.id) {
    event.preventDefault();
    return startCrop(editor, crop.dataset.id, crop.dataset.cropHandle as Corner);
  }
  if (editor.cropId) {
    editor.cropId = null;
    editor.emit();
  }
  const handle = pressedElement(event, ".handle");
  if (editor.tool !== "select" || !handle?.dataset.handle || !handle.dataset.id) return undefined;
  if (findNode(editor.doc.root, handle.dataset.id)?.locked) return undefined;
  return startResize(editor, world, handle.dataset.handle, handle.dataset.id);
}

/** Frame titles are real DOM above the frame: a double click renames inline. */
function pressTitle({ editor, event }: PressContext, isDouble: boolean): Answer {
  const id = editor.tool === "select" ? titledFrame(event) : undefined;
  if (!id) return undefined;
  if (!editor.selection.has(id)) editor.select([id]);
  if (isDouble) enterTitleEdit(editor, id);
  return null;
}

function pressWithTool({ editor, screen, world, isDeep }: PressContext): Answer {
  const use = TOOL_USES[editor.tool];
  return use && (use(editor, { screen, world, isDeep }) ?? null);
}

/** Edits a text, follows a link, or writes into an empty place. */
function pressTwice({ editor, world, navigate }: PressContext): Answer {
  const node = layerAt(editor, world)?.node;
  if (node?.type === "text") {
    enterTextEdit(editor, node.id);
    return null;
  }
  const link = node && linkOf(node);
  if (link) {
    navigate(link.screen, link.state);
    return null;
  }
  if ((node && !isPlainShape(node)) || editor.tool !== "select") return undefined;
  addText(editor, world);
  return null;
}

function pressLayer({ editor, event, screen, world, isDeep }: PressContext): Drag {
  const extendsSelection = event.shiftKey;
  const hit = pickLayer(editor, layerAt(editor, world), isDeep);
  if (!hit) {
    if (!extendsSelection) editor.clearSelection();
    return startMarquee(editor, screen, extendsSelection ? editor.selectedIds() : []);
  }
  const { id } = hit.node;
  if (extendsSelection) editor.toggleSelect(id);
  else if (!editor.selection.has(id)) editor.select([id]);
  return startMove(editor, world, id, extendsSelection);
}

const firstAnswer = (context: PressContext, ways: ReadonlyArray<(context: PressContext) => Answer>): Answer => {
  for (const way of ways) {
    const answer = way(context);
    if (answer !== undefined) return answer;
  }
  return undefined;
};

/** Does what a press means, and returns the drag it starts. */
export function press(context: PressContext): Drag | null {
  const before = firstAnswer(context, [pressView, pressToTrack, pressHandle]);
  if (before !== undefined) return before;
  const isDouble = context.isDouble(context.screen);
  const isTwice = (): Answer => (isDouble ? pressTwice(context) : undefined);
  return firstAnswer(context, [(pressed) => pressTitle(pressed, isDouble), pressWithTool, isTwice, pressLayer]) ?? null;
}

const DOUBLE_CLICK_TIME = 350;
const DOUBLE_CLICK_DISTANCE = 6;

/**
 * Double clicks are detected here instead of via the dblclick event: a
 * selection changes the elements under the pointer, so the browser may not see
 * two clicks on the same one.
 */
export function createDoubleClicks(): (at: Point) => boolean {
  let last: { time: number; at: Point } | null = null;
  return (at) => {
    const time = performance.now();
    const isSecond = last !== null && time - last.time < DOUBLE_CLICK_TIME && Math.hypot(at.x - last.at.x, at.y - last.at.y) < DOUBLE_CLICK_DISTANCE;
    last = { time, at };
    return isSecond;
  };
}
