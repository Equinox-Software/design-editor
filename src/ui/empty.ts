// What a view shows while there is nothing in it yet.

import { el } from "./dom.ts";
import { glyph, type Glyph } from "./glyphs.ts";

export function emptyState(icon: Glyph, title: string, text = "", ...actions: HTMLElement[]): HTMLElement {
  const mark = el("span", "grid place-items-center size-11 mb-1.5 rounded-xl bg-base-200 text-muted [&_.glyph]:size-5");
  mark.append(glyph(icon));
  const box = el("div", "flex flex-col items-center gap-1.5 m-auto py-10 px-6 text-center [&>.btn]:mt-2 [#tokens-list>&]:col-span-full");
  box.append(mark, el("strong", "font-display text-lg tracking-[-0.015em]", title));
  if (text) box.append(el("p", "max-w-[46ch] m-0 text-muted text-base leading-[1.5] text-pretty", text));
  box.append(...actions);
  return box;
}
