// A text field for code: the browser's own textarea on top, for typing,
// selecting and copying, with transparent letters. Behind it lie the colored
// text and, below that, marks for mistakes, matches and brackets.

import { m } from "../../paraglide/messages.js";
import { el } from "../../ui/dom.ts";
import { glyphButton } from "../../ui/glyphs.ts";
import type { Language } from "../../exchange/code/highlight.ts";
import { createFindBar } from "./code-find.ts";
import { type CodeActions, keyAction } from "./code-keys.ts";
import { createCodePaint } from "./code-paint.ts";
import { createCodeProblems } from "./code-problems.ts";
import { createSuggestions } from "./code-suggestions.ts";
import { TextHistory, type Snapshot } from "./text-history.ts";
import { deletePair, indentLines, matchingBrackets, moveLines, newLine, toggleComment, typeCharacter } from "../../exchange/code/typing.ts";
import type { Edit, Selection } from "../../exchange/code/text-edit.ts";
import type { Problem } from "../../exchange/code/problems.ts";
import type { Suggestions } from "../../exchange/code/suggestions.ts";

export interface CodeFieldOptions {
  language: Language;
  check?(text: string): Problem[];
  /** Returns the tidied text; null when it cannot be tidied yet. */
  format?(text: string): string | null;
  suggest?(text: string, caret: number): Suggestions | null;
  /** What starts a comment, when the language has them. */
  comment?: string;
  /** Runs on Ctrl/Cmd+Enter. */
  submit?(): void;
}

export interface CodeField {
  readonly element: HTMLTextAreaElement;
  /** Setting it loads another text and forgets the history. */
  value: string;
  /** Checks right away; the problems, errors first. */
  check(): Problem[];
  reveal(place: Selection): void;
}

const isMac = typeof navigator !== "undefined" && /Mac|iP(hone|ad)/.test(navigator.platform);
const HOLDER =
  "flex flex-1 flex-col min-w-0 min-h-0 text-base-content font-mono text-sm leading-4.75 [.jf-field_&]:min-h-35 [.jf-field_&]:border [.jf-field_&]:border-base-300 [.jf-field_&]:rounded-lg [.jf-field_&]:bg-base-200 [.jf-field_&]:text-sm [.jf-field_&]:leading-4.5 [.jf-field-messages_&]:min-h-22.5 [.jf-field_&]:focus-within:border-primary [#theme-body_&]:h-47.5 [#theme-body_&]:min-h-30 [#theme-body_&]:overflow-hidden [#theme-body_&]:mt-2 [#theme-body_&]:mb-1 [#theme-body_&]:mx-0 [#theme-body_&]:border [#theme-body_&]:border-base-300 [#theme-body_&]:rounded-lg [#theme-body_&]:bg-base-200 [#theme-body_&]:text-xs [#theme-body_&]:leading-4.25 [#theme-body_&]:resize-y pointer-coarse:[.jf-field_&]:text-lg pointer-coarse:[.jf-field_&]:leading-5.5";
const TOOL = "btn btn-ghost btn-square btn-sm";
const keys = (key: string): string => `${isMac ? "⌘" : `${m.key_ctrl()}+`}${key}`;

export function createCodeField(element: HTMLTextAreaElement, options: CodeFieldOptions): CodeField {
  const holder = el("div", HOLDER);
  element.replaceWith(holder);
  element.wrap = "off";
  element.spellcheck = false;
  element.autocapitalize = "off";
  element.setAttribute("autocomplete", "off");

  let value = element.value;
  let brackets: [number, number] | null = null;

  const paint = createCodePaint(element, options.language, () => ({
    problems: problems.known(),
    brackets,
    matches: find.matches,
    currentMatch: find.currentMatch,
  }));
  const { schedule, lineOf, pointOf } = paint;

  const read = (): void => {
    value = element.value;
    paint.setText(value);
  };

  /** Goes to the next mistake after the caret, and to the first one after the last. */
  const goToNext = (found: Problem[]): void => {
    const next = found.find(({ start }) => start > element.selectionStart) ?? found[0];
    if (next) reveal({ start: next.start, end: next.start });
  };
  const problems = createCodeProblems(() => value, options.check, goToNext, schedule);

  // ---------------------------------------------------------- history

  const history = new TextHistory(value);
  const undoButton = glyphButton(TOOL, "undo", m.undo(), m.code_undo_title({ keys: keys("Z") }), () => travel(history.undo()));
  const redoButton = glyphButton(TOOL, "redo", m.redo(), m.code_redo_title({ keys: isMac ? "⇧⌘Z" : keys("Y") }), () => travel(history.redo()));

  const showHistory = (): void => {
    undoButton.disabled = !history.canUndo;
    redoButton.disabled = !history.canRedo;
  };

  const travel = (target: Snapshot | null): void => {
    if (!target) return;
    const { scrollTop, scrollLeft } = element;
    element.value = target.text;
    element.scrollTop = scrollTop;
    element.scrollLeft = scrollLeft;
    announce("history");
    reveal(target);
    showHistory();
  };

  /** What the next input event is about: the browser's own typing, an edit made here or the history. */
  let source: "typing" | "edit" | "history" = "typing";

  /** Tells everybody that listens for input. */
  const announce = (what: "edit" | "history"): void => {
    source = what;
    element.dispatchEvent(new Event("input", { bubbles: true }));
    source = "typing";
  };

  const apply = (edit: Edit | null): void => {
    if (!edit) return;
    element.setRangeText(edit.insert, edit.from, edit.to, "end");
    element.setSelectionRange(edit.start, edit.end);
    announce("edit");
    keepInView();
  };

  // ---------------------------------------------------------- places

  const keepInView = (): void => {
    const { x, y, height } = pointOf(element.selectionEnd);
    if (y < 0) element.scrollTop += y - height;
    else if (y + height * 2 > element.clientHeight) element.scrollTop += y + height * 2 - element.clientHeight;
    if (x < 0 || x > element.clientWidth - 20) element.scrollLeft += x < 0 ? x - 40 : x - element.clientWidth + 60;
  };

  const reveal = (place: Selection): void => {
    element.focus({ preventScroll: true });
    element.setSelectionRange(place.start, place.end);
    const { y, height } = pointOf(place.start);
    if (y < 0 || y + height * 2 > element.clientHeight) element.scrollTop += y - element.clientHeight / 3;
    keepInView();
    schedule();
  };

  const suggestions = createSuggestions(element, { suggest: (caret) => options.suggest?.(value, caret) ?? null, apply, pointOf });
  paint.text.append(suggestions.list);
  const find = createFindBar(element, { apply, reveal, schedule });

  // ---------------------------------------------------------- tools

  const prettify = (): void => {
    const tidy = options.format?.(value);
    if (tidy === undefined || tidy === value) return;
    if (tidy === null) {
      const [first] = problems.check();
      if (first) reveal({ start: first.start, end: first.start });
      return;
    }
    // The caret stays in the same place of its line's text.
    const line = lineOf(element.selectionStart);
    const caret = Math.min(tidy.length, tidy.split("\n").slice(0, line).join("\n").length + (line > 0 ? 1 : 0));
    const { scrollTop } = element;
    apply({ from: 0, to: value.length, insert: tidy, start: caret, end: caret });
    element.scrollTop = scrollTop;
    keepInView();
  };

  const tools = el("div", "flex flex-none items-center gap-1 py-1 px-2 border-b border-b-base-300 font-sans text-sm leading-[1.4]");
  tools.append(
    undoButton,
    redoButton,
    glyphButton(TOOL, "search", m.code_find(), m.code_find_title({ keys: keys("F") }), () => find.open(false)),
  );
  if (options.format) tools.append(glyphButton(TOOL, "prettify", m.code_prettify(), m.code_prettify_title(), prettify));
  tools.append(problems.status);
  holder.append(tools, find.bar, paint.area);

  // ---------------------------------------------------------- keys

  const selectionNow = (): Selection => ({ start: element.selectionStart, end: element.selectionEnd });
  let isTabFree = false;
  const actions: CodeActions = {
    undo: () => travel(history.undo()),
    redo: () => travel(history.redo()),
    find: () => find.open(false),
    replace: () => find.open(true),
    nextMatch: () => find.goOn(1),
    previousMatch: () => find.goOn(-1),
    get closeFind() {
      return find.isOpen ? find.close : undefined;
    },
    suggest: () => suggestions.open(true),
    submit: options.submit,
    comment: options.comment === undefined ? undefined : () => apply(toggleComment(value, selectionNow(), options.comment!)),
    prettify: options.format && prettify,
    moveUp: () => apply(moveLines(value, selectionNow(), -1)),
    moveDown: () => apply(moveLines(value, selectionNow(), 1)),
    indent: () => apply(indentLines(value, selectionNow(), false)),
    outdent: () => apply(indentLines(value, selectionNow(), true)),
    freeTab: () => (isTabFree = true),
  };

  element.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    const isCommand = (event.ctrlKey || event.metaKey) && !event.altKey;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    const press = { key, code: event.code, shift: event.shiftKey, alt: event.altKey, isCommand, isTabFree };
    if (key !== "Tab" && key !== "Shift") isTabFree = false;
    const run = suggestions.keyAction(key, isCommand || event.shiftKey) ?? keyAction(press, actions);
    if (!run) return;
    event.preventDefault();
    event.stopPropagation();
    run();
  });

  element.addEventListener("beforeinput", (event) => {
    const selection = selectionNow();
    const { inputType, data } = event;
    // The browser's own history does not know the edits made here.
    if (inputType === "historyUndo" || inputType === "historyRedo") {
      event.preventDefault();
      if (inputType === "historyUndo") travel(history.undo());
      else travel(history.redo());
      return;
    }
    let edit: Edit | null = null;
    if (inputType === "insertLineBreak" || inputType === "insertParagraph") edit = newLine(value, selection);
    else if (inputType === "insertText" && data?.length === 1) edit = typeCharacter(value, selection, data);
    else if (inputType === "deleteContentBackward") edit = deletePair(value, selection);
    if (!edit) return;
    event.preventDefault();
    apply(edit);
    if (inputType === "insertText") suggestions.open(false);
  });

  element.addEventListener("input", (event) => {
    read();
    if (source !== "history") {
      const { inputType = "" } = event;
      history.remember({ text: value, ...selectionNow() }, source === "typing" && /^(?:insertText|deleteContent)/.test(inputType));
      showHistory();
    }
    find.refresh();
    problems.plan();
    if (source === "typing") suggestions.open(false);
    else suggestions.close();
  });

  // Drawn at once: a frame later the colors would trail behind the text.
  element.addEventListener(
    "scroll",
    () => {
      suggestions.close();
      paint.draw();
    },
    { passive: true },
  );
  element.addEventListener("blur", suggestions.close);
  document.addEventListener("selectionchange", () => {
    if (document.activeElement !== element) return;
    history.moveCaret(selectionNow());
    brackets = element.selectionStart === element.selectionEnd ? matchingBrackets(value, element.selectionStart) : null;
    schedule();
  });
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(schedule).observe(element);

  read();
  showHistory();

  return {
    element,
    get value() {
      return element.value;
    },
    set value(next) {
      element.value = next;
      brackets = null;
      read();
      history.reset(value);
      showHistory();
      find.refresh();
      problems.check();
    },
    check: problems.check,
    reveal,
  };
}
