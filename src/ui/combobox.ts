// A text field with a list of choices below it. The keys that work in it are up to who uses it.

import { el } from "./dom.ts";

export interface Combobox<T> {
  /** Draws the choices, shows them when there are any and marks the first one. */
  offer(options: readonly T[]): void;
  open(): void;
  close(): void;
  isOpen(): boolean;
  /** Marks the choice that many places further, from the end on to the start. */
  move(by: number): void;
  /** The marked choice. */
  marked(): T;
}

export interface ComboboxOptions<T> {
  field: HTMLInputElement;
  list: HTMLElement;
  label: string;
  listLabel: string;
  /** Fills the row of a choice. */
  row(option: T): HTMLElement;
  choose(option: T): void;
}

/** The list needs an id, and starts hidden. */
export function createCombobox<T>({ field, list, label, listLabel, row, choose }: ComboboxOptions<T>): Combobox<T> {
  let options: readonly T[] = [];
  let active = 0;

  Object.assign(field, { type: "text", spellcheck: false, autocomplete: "off" });
  const attributes = { role: "combobox", "aria-label": label, "aria-expanded": "false", "aria-controls": list.id, "aria-autocomplete": "list" };
  for (const [name, value] of Object.entries(attributes)) field.setAttribute(name, value);
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-label", listLabel);

  const show = (isShown: boolean): void => {
    list.classList.toggle("hidden", !isShown);
    field.setAttribute("aria-expanded", String(isShown));
    if (!isShown) field.removeAttribute("aria-activedescendant");
  };

  const mark = (index: number): void => {
    active = index;
    [...list.children].forEach((option, at) => option.setAttribute("aria-selected", String(at === index)));
    const option = list.children[index];
    if (!option) return;
    field.setAttribute("aria-activedescendant", option.id);
    option.scrollIntoView?.({ block: "nearest" });
  };

  const drawRow = (option: T, index: number): HTMLElement => {
    const element = row(option);
    element.id = `${list.id}-${index}`;
    element.setAttribute("role", "option");
    // The press must not take the focus out of the field, which would close the list first.
    element.addEventListener("mousedown", (event) => event.preventDefault());
    element.addEventListener("click", () => choose(option));
    return element;
  };

  return {
    offer(found) {
      options = found;
      list.replaceChildren(...found.map(drawRow));
      show(found.length > 0);
      if (found.length > 0) mark(0);
    },
    open: () => show(true),
    close: () => show(false),
    isOpen: () => !list.classList.contains("hidden"),
    move: (by) => mark((active + by + options.length) % options.length),
    marked: () => options[active],
  };
}

export const optionList = (id: string, className: string): HTMLElement => Object.assign(el("ul", `hidden ${className}`), { id });
