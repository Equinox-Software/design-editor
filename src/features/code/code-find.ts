// The bar to find and replace text in a code field.

import { findMatches, replaceMatches, replacementFor, type Edit, type FindOptions, type Selection } from "../../exchange/code-text.ts";
import { el } from "../../ui/dom.ts";
import { glyphButton } from "../../ui/glyphs.ts";

export interface FindHost {
  apply(edit: Edit): void;
  reveal(place: Selection): void;
  /** Draws the marks again. */
  schedule(): void;
}

export interface FindBar {
  readonly bar: HTMLElement;
  readonly isOpen: boolean;
  readonly matches: Selection[];
  /** Index of the match the caret is on, -1 without one. */
  readonly currentMatch: number;
  open(isReplacing: boolean): void;
  close(): void;
  /** Looks again after the text changed. */
  refresh(): void;
  goOn(direction: 1 | -1): void;
}

function button(className: string, text: string, title: string, run: () => void): HTMLButtonElement {
  const node = el("button", className, text);
  node.type = "button";
  node.title = title;
  node.setAttribute("aria-label", title);
  node.addEventListener("click", run);
  return node;
}

export function createFindBar(element: HTMLTextAreaElement, host: FindHost): FindBar {
  let matches: Selection[] = [];
  let currentMatch = -1;
  const bar = el("div", "code-find hidden");
  bar.setAttribute("role", "search");
  const query = el("input", "input input-xs");
  const replacement = el("input", "input input-xs");
  const count = el("span", "code-find-count");
  count.setAttribute("aria-live", "polite");
  const how: FindOptions = { isCase: false, isRegex: false };

  const refresh = (): void => {
    if (bar.classList.contains("hidden")) return;
    query.classList.remove("invalid");
    try {
      matches = findMatches(element.value, query.value, how);
    } catch {
      matches = [];
      query.classList.add("invalid");
    }
    currentMatch = matches.findIndex(({ start, end }) => start === element.selectionStart && end === element.selectionEnd);
    showCount();
    host.schedule();
  };

  const showCount = (): void => {
    count.textContent = query.classList.contains("invalid")
      ? "Not a pattern"
      : !query.value
        ? ""
        : matches.length === 0
          ? "Not found"
          : currentMatch < 0
            ? `${matches.length} found`
            : `${currentMatch + 1} of ${matches.length}`;
  };

  const goTo = (index: number): void => {
    if (matches.length === 0) return;
    const active = document.activeElement as HTMLElement | null;
    currentMatch = (index + matches.length) % matches.length;
    const target = currentMatch;
    host.reveal(matches[target]);
    // Going through matches leaves the cursor in the search.
    if (active && bar.contains(active)) active.focus();
    currentMatch = target;
    showCount();
    host.schedule();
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
    const insert = replacementFor(element.value, { start, end }, query.value, replacement.value, how);
    host.apply({ from: start, to: end, insert, start: start + insert.length, end: start + insert.length });
    goOn(1);
  };

  const replaceAll = (): void => {
    if (matches.length === 0) return;
    const amount = matches.length;
    const caret = element.selectionStart;
    host.apply({
      from: 0,
      to: element.value.length,
      insert: replaceMatches(element.value, matches, query.value, replacement.value, how),
      start: caret,
      end: caret,
    });
    count.textContent = `${amount} replaced`;
  };

  const open = (isReplacing: boolean): void => {
    const picked = element.value.slice(element.selectionStart, element.selectionEnd);
    if (picked && !picked.includes("\n")) query.value = picked;
    bar.classList.remove("hidden");
    refresh();
    const target = isReplacing && query.value ? replacement : query;
    target.focus();
    target.select();
  };

  const close = (): void => {
    bar.classList.add("hidden");
    matches = [];
    currentMatch = -1;
    element.focus();
    host.schedule();
  };

  const option = (name: keyof FindOptions, label: string, title: string): HTMLButtonElement => {
    const node = button("btn btn-outline btn-xs", label, title, () => {
      how[name] = !how[name];
      node.setAttribute("aria-pressed", String(how[name]));
      node.classList.toggle("active", how[name]);
      refresh();
    });
    node.setAttribute("aria-pressed", "false");
    return node;
  };

  for (const [input, label] of [
    [query, "Find"],
    [replacement, "Replace with"],
  ] as const) {
    input.type = "text";
    input.placeholder = label;
    input.spellcheck = false;
    input.setAttribute("aria-label", label);
  }
  query.addEventListener("input", () => {
    refresh();
    const caret = element.selectionStart;
    if (matches.length > 0)
      goTo(
        Math.max(
          0,
          matches.findIndex(({ start }) => start >= caret),
        ),
      );
  });
  bar.append(
    query,
    option("isCase", "Aa", "Match upper and lower case"),
    option("isRegex", ".*", "Use a regular expression"),
    glyphButton("btn btn-ghost btn-square btn-sm", "up", "Previous match", "Previous match (Shift+Enter)", () => goOn(-1)),
    glyphButton("btn btn-ghost btn-square btn-sm", "down", "Next match", "Next match (Enter)", () => goOn(1)),
    count,
    replacement,
    button("btn btn-outline btn-xs", "Replace", "Replace this match", replaceOne),
    button("btn btn-outline btn-xs", "All", "Replace all matches", replaceAll),
    glyphButton("btn btn-ghost btn-square btn-sm", "close", "Close", "Close (Esc)", close),
  );
  bar.addEventListener("keydown", (event) => {
    event.stopPropagation();
    if (event.key === "Escape") close();
    else if (event.key === "Enter" && event.target === query) goOn(event.shiftKey ? -1 : 1);
    else if (event.key === "Enter" && event.target === replacement) replaceOne();
    else if (event.key.toLowerCase() === "f" && (event.ctrlKey || event.metaKey)) query.select();
    else return;
    event.preventDefault();
  });

  return {
    bar,
    get isOpen() {
      return !bar.classList.contains("hidden");
    },
    get matches() {
      return matches;
    },
    get currentMatch() {
      return currentMatch;
    },
    open,
    close,
    refresh,
    goOn,
  };
}
