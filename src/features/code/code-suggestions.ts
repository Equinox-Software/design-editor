// The list of words to choose from while typing.

import { el } from "../../ui/dom.ts";
import type { Edit } from "../../exchange/code/text-edit.ts";
import type { Suggestions } from "../../exchange/code/suggestions.ts";

export interface SuggestionHost {
  suggest(caret: number): Suggestions | null;
  apply(edit: Edit): void;
  pointOf(at: number): { x: number; y: number; height: number };
}

export interface SuggestionList {
  readonly list: HTMLElement;
  readonly isOpen: boolean;
  /** Without being asked it only opens after the first letter of a word. */
  open(isAsked: boolean): void;
  close(): void;
  /** What a key does in the open list; null when it means nothing there. */
  keyAction(key: string, hasModifier: boolean): (() => void) | null;
}

export function createSuggestions(element: HTMLTextAreaElement, host: SuggestionHost): SuggestionList {
  const list = el(
    "ul",
    "hidden absolute z-2 min-w-45 max-w-105 max-h-50 m-0 overflow-auto p-1 border border-base-300 rounded-lg bg-base-100 shadow-island list-none [&.hidden]:hidden [&_li]:flex [&_li]:justify-between [&_li]:gap-4.5 [&_li]:py-px [&_li]:px-2 [&_li]:rounded-sm [&_li]:cursor-pointer [&_li]:whitespace-nowrap [&_li[aria-selected=true]]:bg-primary-soft [&_small]:text-muted [&_small]:font-sans",
  );
  list.setAttribute("role", "listbox");
  list.id = `${element.id}-suggestions`;
  let suggested: Suggestions | null = null;
  let chosen = 0;

  const close = (): void => {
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
    close();
    host.apply({ from, to: element.selectionStart, insert, start: from + insert.length, end: from + insert.length });
  };

  const open = (isAsked: boolean): void => {
    const caret = element.selectionStart;
    suggested = caret === element.selectionEnd ? host.suggest(caret) : null;
    if (!suggested || suggested.items.length === 0 || (!isAsked && suggested.from === caret && element.value[caret - 1] !== '"')) return close();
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
    const { x, y, height } = host.pointOf(suggested.from);
    const below = y + height + list.offsetHeight <= element.clientHeight || y < list.offsetHeight;
    list.style.left = `${Math.max(0, Math.min(x, element.clientWidth - list.offsetWidth - 4))}px`;
    list.style.top = `${below ? y + height + 2 : y - list.offsetHeight - 2}px`;
    choose(0);
  };

  const keyAction = (key: string, hasModifier: boolean): (() => void) | null => {
    if (!suggested) return null;
    if (key === "ArrowDown") return () => choose(chosen + 1);
    if (key === "ArrowUp") return () => choose(chosen - 1);
    if ((key === "Enter" || key === "Tab") && !hasModifier) return () => accept(chosen);
    return key === "Escape" ? close : null;
  };

  return {
    list,
    get isOpen() {
      return suggested !== null;
    },
    open,
    close,
    keyAction,
  };
}
