// Buttons of which one is chosen.

import { SEGMENTS } from "./classes.ts";
import { button, el } from "./dom.ts";
import { type Glyph, showGlyph } from "./glyphs.ts";

export interface Segments<T extends string> {
  element: HTMLElement;
  /** Shows another choice; null for none. */
  show(chosen: T | null): void;
}

export interface Segment<T extends string> {
  id: T;
  label: string;
  title?: string;
  /** Shown in place of the label. */
  icon?: Glyph;
}

/** `choose` is called for a click; whoever made the buttons shows the new choice. */
export function segments<T extends string>(label: string, options: ReadonlyArray<Segment<T>>, chosen: T | null, choose: (id: T) => void): Segments<T> {
  const element = el("div", SEGMENTS);
  element.setAttribute("role", "group");
  element.setAttribute("aria-label", label);
  const buttons = options.map(({ id, label: text, title, icon }) => {
    const node = button("", icon ? "" : text, () => choose(id), title);
    if (icon) showGlyph(node, icon, text);
    return node;
  });
  element.append(...buttons);
  const show = (id: T | null): void => {
    for (const [index, node] of buttons.entries()) {
      const isChosen = options[index].id === id;
      node.classList.toggle("active", isChosen);
      node.setAttribute("aria-pressed", String(isChosen));
    }
  };
  show(chosen);
  return { element, show };
}
