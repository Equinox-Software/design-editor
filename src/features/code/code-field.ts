// A text field for code: the browser's own textarea on top, for typing,
// selecting and copying, with transparent letters. Behind it lie the colored
// text and, below that, marks for mistakes, matches and brackets.

import { m } from "../../paraglide/messages.js";
import { el } from "../../ui/dom.ts";
import { levelIcon } from "../../ui/alert.ts";
import { glyphButton } from "../../ui/glyphs.ts";
import type { Language } from "../../exchange/code/highlight.ts";
import { createFindBar } from "./code-find.ts";
import { createCodePaint } from "./code-paint.ts";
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

const CHECK_DELAY = 350;
const isMac = typeof navigator !== "undefined" && /Mac|iP(hone|ad)/.test(navigator.platform);
const keys = (key: string): string => `${isMac ? "⌘" : `${m.key_ctrl()}+`}${key}`;

export function createCodeField(element: HTMLTextAreaElement, options: CodeFieldOptions): CodeField {
  const holder = el(
    "div",
    "flex flex-1 flex-col min-w-0 min-h-0 text-base-content font-mono text-sm leading-4.75 [.jf-field_&]:min-h-35 [.jf-field_&]:border [.jf-field_&]:border-base-300 [.jf-field_&]:rounded-lg [.jf-field_&]:bg-base-200 [.jf-field_&]:text-sm [.jf-field_&]:leading-4.5 [.jf-field-messages_&]:min-h-22.5 [.jf-field_&]:focus-within:border-primary [#theme-body_&]:h-47.5 [#theme-body_&]:min-h-30 [#theme-body_&]:overflow-hidden [#theme-body_&]:mt-2 [#theme-body_&]:mb-1 [#theme-body_&]:mx-0 [#theme-body_&]:border [#theme-body_&]:border-base-300 [#theme-body_&]:rounded-lg [#theme-body_&]:bg-base-200 [#theme-body_&]:text-xs [#theme-body_&]:leading-4.25 [#theme-body_&]:resize-y pointer-coarse:[.jf-field_&]:text-lg pointer-coarse:[.jf-field_&]:leading-5.5",
  );
  element.replaceWith(holder);
  element.wrap = "off";
  element.spellcheck = false;
  element.autocapitalize = "off";
  element.setAttribute("autocomplete", "off");

  let value = element.value;
  let problems: Problem[] = [];
  let brackets: [number, number] | null = null;

  const paint = createCodePaint(element, options.language, () => ({ problems, brackets, matches: find.matches, currentMatch: find.currentMatch }));
  const { schedule, lineOf, pointOf } = paint;

  const read = (): void => {
    value = element.value;
    paint.setText(value);
  };

  // ---------------------------------------------------------- mistakes

  const status = el("button", "code-status [&.error]:text-error [&.warning]:text-warning flex-1 min-w-0 truncate bg-transparent text-sm text-right");
  status.type = "button";
  status.hidden = true;
  let checkTimer: ReturnType<typeof setTimeout> | undefined;
  let checkTime = 0;

  const showStatus = (): void => {
    const [worst] = problems.filter(({ severity }) => severity === "error").concat(problems);
    status.className = `code-status [&.error]:text-error [&.warning]:text-warning flex-1 min-w-0 truncate bg-transparent text-sm text-right ${worst?.severity ?? ""}`;
    status.textContent = worst
      ? `${m.code_problem({ line: worst.line, message: worst.message })}${problems.length > 1 ? ` (+${problems.length - 1})` : ""}`
      : "";
    if (worst) status.prepend(levelIcon(worst.severity));
    status.hidden = !worst;
    status.title = problems.map(({ line, message }) => m.code_problem({ line, message })).join("\n");
  };

  const check = (): Problem[] => {
    clearTimeout(checkTimer);
    const start = performance.now();
    problems = value.trim() === "" ? [] : (options.check?.(value) ?? []);
    checkTime = performance.now() - start;
    showStatus();
    schedule();
    return [...problems].sort((a, b) => Number(b.severity === "error") - Number(a.severity === "error"));
  };

  const planCheck = (): void => {
    if (!options.check) return;
    clearTimeout(checkTimer);
    // A design that takes long to check is checked after a longer pause.
    checkTimer = setTimeout(check, CHECK_DELAY + checkTime * 3);
  };

  /** Goes to the next mistake after the caret, and to the first one after the last. */
  status.addEventListener("click", () => {
    const next = problems.find(({ start }) => start > element.selectionStart) ?? problems[0];
    if (next) reveal({ start: next.start, end: next.start });
  });

  // ---------------------------------------------------------- history

  const history = new TextHistory(value);
  const undoButton = glyphButton("btn btn-ghost btn-square btn-sm", "undo", m.undo(), m.code_undo_title({ keys: keys("Z") }), () => travel(history.undo()));
  const redoButton = glyphButton("btn btn-ghost btn-square btn-sm", "redo", m.redo(), m.code_redo_title({ keys: isMac ? "⇧⌘Z" : keys("Y") }), () =>
    travel(history.redo()),
  );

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
      const [first] = check();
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
    glyphButton("btn btn-ghost btn-square btn-sm", "search", m.code_find(), m.code_find_title({ keys: keys("F") }), () => find.open(false)),
  );
  if (options.format) tools.append(glyphButton("btn btn-ghost btn-square btn-sm", "prettify", m.code_prettify(), m.code_prettify_title(), prettify));
  tools.append(status);
  holder.append(tools, find.bar, paint.area);

  // ---------------------------------------------------------- keys

  /** After Escape, Tab leaves the field instead of indenting. */
  let isTabFree = false;

  element.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    const selection = { start: element.selectionStart, end: element.selectionEnd };
    const command = (event.ctrlKey || event.metaKey) && !event.altKey;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    const wasTabFree = isTabFree;
    if (key !== "Tab" && key !== "Shift") isTabFree = false;

    const run = ((): (() => void) | null => {
      const listAction = suggestions.keyAction(key, command || event.shiftKey);
      if (listAction) return listAction;
      if (command && key === "z") return () => (event.shiftKey ? travel(history.redo()) : travel(history.undo()));
      if (command && key === "y") return () => travel(history.redo());
      if (command && key === "f") return () => find.open(false);
      if (command && key === "h") return () => find.open(true);
      if (command && key === "Enter" && options.submit) return options.submit;
      if (command && key === " ") return () => suggestions.open(true);
      if (command && (key === "/" || event.code === "Slash") && options.comment) return () => apply(toggleComment(value, selection, options.comment!));
      if (key === "F3") return () => find.goOn(event.shiftKey ? -1 : 1);
      if (event.altKey && event.shiftKey && event.code === "KeyF" && options.format) return prettify;
      if (event.altKey && !command && (key === "ArrowUp" || key === "ArrowDown")) return () => apply(moveLines(value, selection, key === "ArrowUp" ? -1 : 1));
      if (key === "Tab" && !command && !event.altKey && !wasTabFree) return () => apply(indentLines(value, selection, event.shiftKey));
      if (key === "Escape" && find.isOpen) return find.close;
      if (key === "Escape" && !wasTabFree) return () => (isTabFree = true);
      return null;
    })();
    if (!run) return;
    event.preventDefault();
    event.stopPropagation();
    run();
  });

  element.addEventListener("beforeinput", (event) => {
    const selection = { start: element.selectionStart, end: element.selectionEnd };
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
      history.remember(
        { text: value, start: element.selectionStart, end: element.selectionEnd },
        source === "typing" && /^(?:insertText|deleteContent)/.test(inputType),
      );
      showHistory();
    }
    find.refresh();
    planCheck();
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
    history.moveCaret({ start: element.selectionStart, end: element.selectionEnd });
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
      check();
    },
    check,
    reveal,
  };
}
