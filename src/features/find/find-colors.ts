// The colors of the design, the most used first, to pick one to look for.

import { resolveColor } from "../../core/design/tokens.ts";
import { normalColor } from "../../core/editing/find.ts";
import type { Editor } from "../../core/editing/state.ts";
import { m } from "../../paraglide/messages.js";
import { button } from "../../ui/dom.ts";

const MAX_COLORS = 24;
const SWATCH = "size-5 p-0 border border-hairline rounded-sm aria-pressed:outline-2 aria-pressed:outline-primary aria-pressed:outline-offset-1";

function countColors(editor: Editor): Map<string, number> {
  const counts = new Map<string, number>();
  const count = (value: string): void => {
    if (value !== "none") counts.set(normalColor(value), (counts.get(normalColor(value)) ?? 0) + 1);
  };
  for (const { node } of editor.layout().values()) {
    count(node.fill);
    if (node.type === "text" || node.type === "icon") count(node.textColor);
    if (node.border) count(node.border.color);
  }
  return counts;
}

export function colorSwatches(editor: Editor, chosen: string, pick: (color: string) => void): HTMLElement[] {
  const mostUsed = [...countColors(editor)].sort((a, b) => b[1] - a[1]).slice(0, MAX_COLORS);
  return mostUsed.map(([color, count]) => {
    const label = m.find_color_uses({ color, count });
    const swatch = button(SWATCH, "", () => pick(color), label);
    swatch.setAttribute("aria-label", label);
    swatch.setAttribute("aria-pressed", String(normalColor(chosen) === color));
    swatch.style.background = resolveColor(editor.doc, color);
    return swatch;
  });
}
