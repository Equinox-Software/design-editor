// What a view shows while there is nothing in it yet.

import { el } from "./dom.ts";
import { glyph, type Glyph } from "./glyphs.ts";

export function emptyState(icon: Glyph, title: string, text = "", ...actions: HTMLElement[]): HTMLElement {
  const mark = el("span", "empty-state-mark");
  mark.append(glyph(icon));
  const box = el("div", "empty-state");
  box.append(mark, el("strong", "empty-state-title", title));
  if (text) box.append(el("p", "empty-state-text", text));
  box.append(...actions);
  return box;
}
