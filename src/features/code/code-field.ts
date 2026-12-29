// A text field for code: the browser's own textarea on top, for typing,
// selecting and copying, with transparent letters. Behind it lie the colored
// text and, below that, marks for mistakes, matches and brackets.
// Only the lines on screen are drawn, so a design of any size stays quick.

import { levelIcon } from "../../ui/alert.ts";
import { glyphButton } from "../../ui/glyphs.ts";
import { deletePair, findMatches, indentLines, matchingBrackets, moveLines, newLine, replaceMatches, replacementFor, toggleComment, typeCharacter, type Edit, type FindOptions, type Problem, type Selection, type Suggestions } from "../../exchange/code-text.ts";
import { START, tokenizeLine, tokensToHtml, type Language, type LineState } from "../../exchange/highlight.ts";
import { escapeHtml } from "../../exchange/markdown.ts";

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

interface Snapshot extends Selection {
  text: string;
}

interface Mark extends Selection {
  kind: "error" | "warning" | "match" | "current" | "bracket";
}

/** Lines drawn above and below the visible ones, for scrolling. */
const SPARE_LINES = 12;
const CHECK_DELAY = 350;
/** Letters typed without a longer pause are undone together. */
const TYPING_PAUSE = 900;
const MAX_HISTORY = 300;
/** Characters the history may hold, about 60 MB. */
const MAX_HISTORY_SIZE = 30_000_000;

const isMac = typeof navigator !== "undefined" && /Mac|iP(hone|ad)/.test(navigator.platform);
const keys = (key: string): string => `${isMac ? "⌘" : "Ctrl+"}${key}`;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(className: string, text: string, title: string, run: () => void): HTMLButtonElement {
  const node = el("button", className, text);
  node.type = "button";
  node.title = title;
  node.setAttribute("aria-label", title);
  node.addEventListener("click", run);
  return node;
}

/** First index whose value is above the wanted one. */
function firstAbove(length: number, valueAt: (index: number) => number, wanted: number): number {
  let low = 0;
  let high = length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (valueAt(middle) > wanted) high = middle;
    else low = middle + 1;
  }
  return low;
}

export function createCodeField(element: HTMLTextAreaElement, options: CodeFieldOptions): CodeField {
  const { language } = options;
  const holder = el("div", "code-field");
  const area = el("div", "code-area");
  const gutter = el("pre", "code-gutter");
  const text = el("div", "code-text");
  const underlay = el("pre", "code-marks");
  const paint = el("pre", "code-paint");
  for (const layer of [gutter, underlay, paint]) layer.setAttribute("aria-hidden", "true");
  element.replaceWith(holder);
  text.append(underlay, paint, element);
  area.append(gutter, text);
  element.wrap = "off";
  element.spellcheck = false;
  element.autocapitalize = "off";
  element.setAttribute("autocomplete", "off");

  let value = element.value;
  let lines: string[] = [""];
  /** Where each line starts in the text. */
  let starts: number[] = [0];
  /** What each line starts inside of, as far as it is known. */
  let states: LineState[] = [START];
  let problems: Problem[] = [];
  let matches: Selection[] = [];
  let currentMatch = -1;
  let brackets: [number, number] | null = null;
  let request = 0;

  // ---------------------------------------------------------- drawing

  const lineOf = (at: number): number => firstAbove(starts.length, (index) => starts[index], at) - 1;

  const marksIn = (from: number, to: number): Mark[] => {
    const marks: Mark[] = [];
    for (let index = firstAbove(matches.length, (match) => matches[match].end, from); index < matches.length && matches[index].start < to; index += 1) marks.push({ ...matches[index], kind: index === currentMatch ? "current" : "match" });
    for (const { start, end, severity } of problems) if (end > from && start < to) marks.push({ start, end, kind: severity });
    for (const at of brackets ?? []) if (at >= from && at < to) marks.push({ start: at, end: at + 1, kind: "bracket" });
    return marks;
  };

  /** A line cut at the edges of its marks, each piece with the classes of all marks on it. */
  const markedLine = (line: string, from: number, marks: Mark[]): string => {
    const own = marks.filter(({ start, end }) => end > from && start <= from + line.length);
    if (own.length === 0) return escapeHtml(line);
    const cuts = [...new Set([0, line.length, ...own.flatMap(({ start, end }) => [start - from, end - from])])].filter((cut) => cut >= 0 && cut <= line.length).sort((a, b) => a - b);
    return cuts.slice(0, -1).map((cut, index) => {
      const next = cuts[index + 1];
      const kinds = own.filter(({ start, end }) => start - from <= cut && end - from >= next).map(({ kind }) => `mark-${kind}`);
      const piece = escapeHtml(line.slice(cut, next));
      return kinds.length > 0 ? `<mark class="${kinds.join(" ")}">${piece}</mark>` : piece;
    }).join("");
  };

  const drawn = new Map<HTMLElement, string>();
  const show = (layer: HTMLElement, html: string, x: number, y: number): void => {
    if (drawn.get(layer) !== html) {
      layer.innerHTML = html;
      drawn.set(layer, html);
    }
    layer.style.transform = `translate(${x}px, ${y}px)`;
  };

  const draw = (): void => {
    request = 0;
    const height = parseFloat(getComputedStyle(element).lineHeight) || 18;
    const first = Math.max(0, Math.floor(element.scrollTop / height) - SPARE_LINES);
    const last = Math.min(lines.length, Math.ceil((element.scrollTop + element.clientHeight) / height) + SPARE_LINES);
    while (states.length <= first) states.push(tokenizeLine(language, lines[states.length - 1], states[states.length - 1]).state);
    const byLine = new Map<number, Problem>();
    for (const problem of problems) if (byLine.get(problem.line - 1)?.severity !== "error") byLine.set(problem.line - 1, problem);
    const marks = first < last ? marksIn(starts[first], starts[last - 1] + lines[last - 1].length + 1) : [];
    const active = lineOf(element.selectionStart);
    const colored: string[] = [];
    const marked: string[] = [];
    const numbers: string[] = [];
    for (let index = first; index < last; index += 1) {
      const { tokens, state } = tokenizeLine(language, lines[index], states[index]);
      states[index + 1] = state;
      const problem = byLine.get(index);
      const note = problem && lines[index].length < 400 ? `<span class="code-note ${problem.severity}">${escapeHtml(problem.message)}</span>` : "";
      colored.push(tokensToHtml(tokens) + note);
      marked.push(markedLine(lines[index], starts[index], marks));
      const kind = problem?.severity ?? (index === active ? "active" : "");
      numbers.push(kind ? `<span class="${kind}">${index + 1}</span>` : String(index + 1));
    }
    const y = first * height - element.scrollTop;
    // The last line break keeps a block as high as its lines when the last one is empty.
    show(paint, `${colored.join("\n")}\n`, -element.scrollLeft, y);
    show(underlay, marks.length > 0 ? `${marked.join("\n")}\n` : "", -element.scrollLeft, y);
    show(gutter, `${numbers.join("\n")}\n`, 0, y);
    gutter.style.minWidth = `${String(lines.length).length + 2}ch`;
  };

  const schedule = (): void => {
    request ||= requestAnimationFrame(draw);
  };

  const read = (): void => {
    value = element.value;
    const next = value.split("\n");
    let same = 0;
    while (same < next.length && same < lines.length && next[same] === lines[same]) same += 1;
    lines = next;
    states = states.slice(0, same + 1);
    starts.length = Math.max(1, Math.min(same, starts.length));
    for (let index = starts.length; index < lines.length; index += 1) starts.push(starts[index - 1] + lines[index - 1].length + 1);
    schedule();
  };

  // ---------------------------------------------------------- mistakes

  const status = el("button", "code-status");
  status.type = "button";
  let checkTimer: ReturnType<typeof setTimeout> | undefined;
  let checkTime = 0;

  const showStatus = (): void => {
    const [worst] = problems.filter(({ severity }) => severity === "error").concat(problems);
    status.className = `code-status ${worst?.severity ?? ""}`;
    status.textContent = worst ? `Line ${worst.line}: ${worst.message}${problems.length > 1 ? ` (+${problems.length - 1})` : ""}` : "";
    if (worst) status.prepend(levelIcon(worst.severity));
    status.title = problems.map(({ line, message }) => `Line ${line}: ${message}`).join("\n");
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

  let undos: Snapshot[] = [];
  let redos: Snapshot[] = [];
  let present: Snapshot = { text: value, start: 0, end: 0 };
  let typedAt = 0;

  const undoButton = glyphButton("icon-btn", "undo", "Undo", `Undo (${keys("Z")})`, () => travel(undos, redos));
  const redoButton = glyphButton("icon-btn", "redo", "Redo", `Redo (${isMac ? "⇧⌘Z" : "Ctrl+Y"})`, () => travel(redos, undos));

  const showHistory = (): void => {
    undoButton.disabled = undos.length === 0;
    redoButton.disabled = redos.length === 0;
  };

  const remember = (isTyping: boolean): void => {
    const now = performance.now();
    if (!isTyping || now - typedAt > TYPING_PAUSE || undos.length === 0) {
      undos.push(present);
      let size = 0;
      const keep = undos.findLastIndex((snapshot, index) => (size += snapshot.text.length) > MAX_HISTORY_SIZE || undos.length - index > MAX_HISTORY);
      undos = undos.slice(keep + 1);
    }
    typedAt = isTyping ? now : 0;
    redos = [];
    present = { text: value, start: element.selectionStart, end: element.selectionEnd };
    showHistory();
  };

  const travel = (from: Snapshot[], to: Snapshot[]): void => {
    const target = from.pop();
    if (!target) return;
    to.push(present);
    present = target;
    typedAt = 0;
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

  const measure = document.createElement("canvas").getContext?.("2d") ?? null;

  /** Where a place in the text is, relative to the visible text. */
  const pointOf = (at: number): { x: number; y: number; height: number } => {
    const style = getComputedStyle(element);
    const height = parseFloat(style.lineHeight) || 18;
    const line = lineOf(at);
    if (measure) measure.font = style.font || `${style.fontSize} ${style.fontFamily}`;
    const width = measure?.measureText(lines[line].slice(0, at - starts[line]).replaceAll("\t", "  ")).width ?? 0;
    return { x: parseFloat(style.paddingLeft) + width - element.scrollLeft, y: parseFloat(style.paddingTop) + line * height - element.scrollTop, height };
  };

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

  // ---------------------------------------------------------- suggestions

  const list = el("ul", "code-suggestions hidden");
  list.setAttribute("role", "listbox");
  list.id = `${element.id}-suggestions`;
  let suggested: Suggestions | null = null;
  let chosen = 0;
  text.append(list);

  const closeSuggestions = (): void => {
    suggested = null;
    list.classList.add("hidden");
    element.removeAttribute("aria-activedescendant");
  };

  const choose = (index: number): void => {
    chosen = (index + list.children.length) % list.children.length;
    [...list.children].forEach((item, at) => item.setAttribute("aria-selected", String(at === chosen)));
    list.children[chosen].scrollIntoView?.({ block: "nearest" });
    element.setAttribute("aria-activedescendant", list.children[chosen].id);
  };

  const accept = (index: number): void => {
    if (!suggested) return;
    const { from, items } = suggested;
    const insert = items[index].insert ?? items[index].label;
    closeSuggestions();
    apply({ from, to: element.selectionStart, insert, start: from + insert.length, end: from + insert.length });
  };

  const suggest = (isAsked: boolean): void => {
    const caret = element.selectionStart;
    suggested = options.suggest && caret === element.selectionEnd ? options.suggest(value, caret) : null;
    if (!suggested || suggested.items.length === 0 || (!isAsked && suggested.from === caret && value[caret - 1] !== '"')) return closeSuggestions();
    list.replaceChildren(
      ...suggested.items.map(({ label, hint }, index) => {
        const item = el("li");
        item.id = `${list.id}-${index}`;
        item.setAttribute("role", "option");
        item.append(el("span", "", label), el("small", "", hint ?? ""));
        // The field must keep the focus, or the list would close before the click.
        item.addEventListener("pointerdown", (event) => event.preventDefault());
        item.addEventListener("click", () => accept(index));
        return item;
      }),
    );
    list.classList.remove("hidden");
    const { x, y, height } = pointOf(suggested.from);
    const below = y + height + list.offsetHeight <= element.clientHeight || y < list.offsetHeight;
    list.style.left = `${Math.max(0, Math.min(x, element.clientWidth - list.offsetWidth - 4))}px`;
    list.style.top = `${below ? y + height + 2 : y - list.offsetHeight - 2}px`;
    choose(0);
  };

  // ---------------------------------------------------------- find and replace

  const bar = el("div", "code-find hidden");
  bar.setAttribute("role", "search");
  const query = el("input");
  const replacement = el("input");
  const count = el("span", "code-find-count");
  count.setAttribute("aria-live", "polite");
  const find: FindOptions = { isCase: false, isRegex: false };

  const refreshMatches = (): void => {
    if (bar.classList.contains("hidden")) return;
    query.classList.remove("invalid");
    try {
      matches = findMatches(value, query.value, find);
    } catch {
      matches = [];
      query.classList.add("invalid");
    }
    currentMatch = matches.findIndex(({ start, end }) => start === element.selectionStart && end === element.selectionEnd);
    showCount();
    schedule();
  };

  const showCount = (): void => {
    count.textContent = query.classList.contains("invalid") ? "Not a pattern" : !query.value ? "" : matches.length === 0 ? "Not found" : currentMatch < 0 ? `${matches.length} found` : `${currentMatch + 1} of ${matches.length}`;
  };

  const goTo = (index: number): void => {
    if (matches.length === 0) return;
    const active = document.activeElement as HTMLElement | null;
    currentMatch = (index + matches.length) % matches.length;
    const target = currentMatch;
    reveal(matches[target]);
    // Going through matches leaves the cursor in the search.
    if (active && bar.contains(active)) active.focus();
    currentMatch = target;
    showCount();
    schedule();
  };

  const goOn = (direction: 1 | -1): void => {
    if (currentMatch >= 0) return goTo(currentMatch + direction);
    const caret = element.selectionStart;
    const next = matches.findIndex(({ start }) => start >= caret);
    goTo(direction > 0 ? Math.max(0, next) : next < 0 ? matches.length - 1 : next - 1);
  };

  const replaceOne = (): void => {
    if (currentMatch < 0) return goOn(1);
    const { start, end } = matches[currentMatch];
    const insert = replacementFor(value, { start, end }, query.value, replacement.value, find);
    apply({ from: start, to: end, insert, start: start + insert.length, end: start + insert.length });
    goOn(1);
  };

  const replaceAll = (): void => {
    if (matches.length === 0) return;
    const amount = matches.length;
    const caret = element.selectionStart;
    apply({ from: 0, to: value.length, insert: replaceMatches(value, matches, query.value, replacement.value, find), start: caret, end: caret });
    count.textContent = `${amount} replaced`;
  };

  const openFind = (isReplacing: boolean): void => {
    const picked = value.slice(element.selectionStart, element.selectionEnd);
    if (picked && !picked.includes("\n")) query.value = picked;
    bar.classList.remove("hidden");
    refreshMatches();
    const target = isReplacing && query.value ? replacement : query;
    target.focus();
    target.select();
  };

  const closeFind = (): void => {
    bar.classList.add("hidden");
    matches = [];
    currentMatch = -1;
    element.focus();
    schedule();
  };

  const option = (name: keyof FindOptions, label: string, title: string): HTMLButtonElement => {
    const node = button("ghost-btn small", label, title, () => {
      find[name] = !find[name];
      node.setAttribute("aria-pressed", String(find[name]));
      node.classList.toggle("active", find[name]);
      refreshMatches();
    });
    node.setAttribute("aria-pressed", "false");
    return node;
  };

  for (const [input, label] of [[query, "Find"], [replacement, "Replace with"]] as const) {
    input.type = "text";
    input.placeholder = label;
    input.spellcheck = false;
    input.setAttribute("aria-label", label);
  }
  query.addEventListener("input", () => {
    refreshMatches();
    const caret = element.selectionStart;
    if (matches.length > 0) goTo(Math.max(0, matches.findIndex(({ start }) => start >= caret)));
  });
  bar.append(
    query,
    option("isCase", "Aa", "Match upper and lower case"),
    option("isRegex", ".*", "Use a regular expression"),
    glyphButton("icon-btn", "up", "Previous match", "Previous match (Shift+Enter)", () => goOn(-1)),
    glyphButton("icon-btn", "down", "Next match", "Next match (Enter)", () => goOn(1)),
    count,
    replacement,
    button("ghost-btn small", "Replace", "Replace this match", replaceOne),
    button("ghost-btn small", "All", "Replace all matches", replaceAll),
    glyphButton("icon-btn", "close", "Close", "Close (Esc)", closeFind),
  );
  bar.addEventListener("keydown", (event) => {
    event.stopPropagation();
    if (event.key === "Escape") closeFind();
    else if (event.key === "Enter" && event.target === query) goOn(event.shiftKey ? -1 : 1);
    else if (event.key === "Enter" && event.target === replacement) replaceOne();
    else if (event.key.toLowerCase() === "f" && (event.ctrlKey || event.metaKey)) query.select();
    else return;
    event.preventDefault();
  });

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

  const tools = el("div", "code-tools");
  tools.append(undoButton, redoButton, glyphButton("icon-btn", "search", "Find", `Find and replace (${keys("F")})`, () => openFind(false)));
  if (options.format) tools.append(glyphButton("icon-btn", "prettify", "Prettify", "Prettify: indent and space the text evenly (Shift+Alt+F)", prettify));
  tools.append(status);
  holder.append(tools, bar, area);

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
      if (suggested) {
        if (key === "ArrowDown") return () => choose(chosen + 1);
        if (key === "ArrowUp") return () => choose(chosen - 1);
        if ((key === "Enter" || key === "Tab") && !command && !event.shiftKey) return () => accept(chosen);
        if (key === "Escape") return closeSuggestions;
      }
      if (command && key === "z") return () => (event.shiftKey ? travel(redos, undos) : travel(undos, redos));
      if (command && key === "y") return () => travel(redos, undos);
      if (command && key === "f") return () => openFind(false);
      if (command && key === "h") return () => openFind(true);
      if (command && key === "Enter" && options.submit) return options.submit;
      if (command && key === " ") return () => suggest(true);
      if (command && (key === "/" || event.code === "Slash") && options.comment) return () => apply(toggleComment(value, selection, options.comment!));
      if (key === "F3") return () => goOn(event.shiftKey ? -1 : 1);
      if (event.altKey && event.shiftKey && event.code === "KeyF" && options.format) return prettify;
      if (event.altKey && !command && (key === "ArrowUp" || key === "ArrowDown")) return () => apply(moveLines(value, selection, key === "ArrowUp" ? -1 : 1));
      if (key === "Tab" && !command && !event.altKey && !wasTabFree) return () => apply(indentLines(value, selection, event.shiftKey));
      if (key === "Escape" && !bar.classList.contains("hidden")) return closeFind;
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
      if (inputType === "historyUndo") travel(undos, redos);
      else travel(redos, undos);
      return;
    }
    let edit: Edit | null = null;
    if (inputType === "insertLineBreak" || inputType === "insertParagraph") edit = newLine(value, selection);
    else if (inputType === "insertText" && data?.length === 1) edit = typeCharacter(value, selection, data);
    else if (inputType === "deleteContentBackward") edit = deletePair(value, selection);
    if (!edit) return;
    event.preventDefault();
    apply(edit);
    if (inputType === "insertText") suggest(false);
  });

  element.addEventListener("input", (event) => {
    read();
    if (source !== "history") {
      const { inputType = "" } = event as InputEvent;
      remember(source === "typing" && /^(?:insertText|deleteContent)/.test(inputType));
    }
    refreshMatches();
    planCheck();
    if (source === "typing") suggest(false);
    else closeSuggestions();
  });

  // Drawn at once: a frame later the colors would trail behind the text.
  element.addEventListener("scroll", () => {
    if (suggested) closeSuggestions();
    draw();
  }, { passive: true });
  element.addEventListener("blur", closeSuggestions);
  document.addEventListener("selectionchange", () => {
    if (document.activeElement !== element) return;
    present = { text: present.text, start: element.selectionStart, end: element.selectionEnd };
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
      undos = [];
      redos = [];
      brackets = null;
      read();
      present = { text: value, start: 0, end: 0 };
      showHistory();
      refreshMatches();
      check();
    },
    check,
    reveal,
  };
}
