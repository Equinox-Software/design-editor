// The keyboard of the editor. A key goes through the steps in `attachKeyboard`
// until one of them takes it.

import type { Editor } from "../../core/editing/state.ts";
import { createArrowKeys } from "./arrow-keys.ts";
import { isCanvasShown, isCovered, isField, isKeyedControl } from "./keyboard-owner.ts";
import { createNamedKeys, isArrow, type NamedKeyHooks } from "./named-keys.ts";
import type { PointerInput } from "./pointer-input.ts";
import { createShortcuts, type ShortcutHooks, type Shortcuts } from "./shortcuts.ts";

export interface KeyboardHooks extends ShortcutHooks, NamedKeyHooks {
  save(): void;
  /** Copies the look of the selected layer and pastes it onto the selection. */
  copyStyle?(): void;
  pasteStyle?(): void;
  /** Opens a tab of the top bar, counted from 0. */
  showTab?(index: number): void;
  /** Closes what was opened over the canvas with a button, such as the settings. */
  leaveView?(): void;
  /** Moves the focus to the newest message; false when there is none. */
  focusToast?(): boolean;
}

/** Returns whether the key is dealt with, even when nothing happened. */
type Step = (event: KeyboardEvent) => boolean;

const hasModifier = (event: KeyboardEvent): boolean => event.metaKey || event.ctrlKey;

function run(shortcuts: Shortcuts, event: KeyboardEvent): boolean {
  const key = event.key.toLowerCase();
  if (!Object.hasOwn(shortcuts, key)) return false;
  // Also keeps a letter out of a field that gets the focus.
  event.preventDefault();
  shortcuts[key](event);
  return true;
}

/** Saves everywhere, also while typing in a field, where the browser would open its own save dialog. */
function attachSaving(save: () => void): void {
  window.addEventListener(
    "keydown",
    (event) => {
      if (!hasModifier(event) || event.altKey || event.key.toLowerCase() !== "s") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      save();
    },
    true,
  );
}

export function attachKeyboard(
  editor: Editor,
  pointer: Pick<PointerInput, "isDragging" | "cancelDrag" | "holdSpace" | "useInMiddle">,
  hooks: KeyboardHooks,
): void {
  const arrows = createArrowKeys(editor);
  const shortcuts = createShortcuts(editor, hooks);
  const namedKeys = createNamedKeys(editor, pointer, arrows, hooks);

  const goWithAlt: Step = (event) => {
    if (!event.altKey || hasModifier(event)) return false;
    if (/^Digit[1-9]$/.test(event.code)) {
      event.preventDefault();
      hooks.showTab?.(Number(event.code.slice(-1)) - 1);
      return true;
    }
    if (event.code !== "KeyT" || !hooks.focusToast?.()) return false;
    event.preventDefault();
    return true;
  };

  const carryStyle: Step = (event) => {
    const key = event.key.toLowerCase();
    if (!hasModifier(event) || !event.altKey || editor.readOnly || (key !== "c" && key !== "v")) return false;
    event.preventDefault();
    if (key === "c") hooks.copyStyle?.();
    else hooks.pasteStyle?.();
    return true;
  };

  const whenReadOnly: Step = (event) => {
    if (editor.readOnly && !hasModifier(event) && !event.altKey) run(shortcuts.singleWhenReadOnly, event);
    return editor.readOnly;
  };

  const anywhere: Step = (event) => hasModifier(event) && run(shortcuts.withModifierAnywhere, event);

  const inField: Step = (event) => isField(event.target);

  const inOtherView: Step = (event) => {
    if (isCanvasShown()) return false;
    if (event.key === "Escape") hooks.leaveView?.();
    else if (hasModifier(event)) run(shortcuts.withModifierInEveryView, event);
    else if (!event.altKey) run(shortcuts.singleInOtherViews, event);
    return true;
  };

  const onControl: Step = (event) => isKeyedControl(event.target) && (event.code === "Space" || event.key === "Enter");

  const holdSpace: Step = (event) => {
    if (event.code !== "Space") return false;
    event.preventDefault();
    pointer.holdSpace(true);
    return true;
  };

  const withModifier: Step = (event) =>
    hasModifier(event) && ((event.shiftKey && run(shortcuts.withShiftAndModifier, event)) || run(shortcuts.withModifier, event));

  const named: Step = (event) => {
    if (!Object.hasOwn(namedKeys, event.key)) return false;
    namedKeys[event.key](event);
    return true;
  };

  const single: Step = (event) => !hasModifier(event) && !event.altKey && run(shortcuts.single, event);

  const steps: readonly Step[] = [goWithAlt, carryStyle, whenReadOnly, anywhere, inField, inOtherView, onControl, holdSpace, withModifier, named, single];

  attachSaving(hooks.save);
  window.addEventListener("keydown", (event) => {
    if (!event.repeat) arrows.release();
    if (event.defaultPrevented || isCovered()) return;
    steps.some((step) => step(event));
  });
  window.addEventListener("blur", arrows.release);
  window.addEventListener("keyup", (event) => {
    if (isArrow(event.key)) arrows.release();
    if (event.code === "Space") pointer.holdSpace(false);
  });
}
