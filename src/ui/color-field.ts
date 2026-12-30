// A color as a swatch and a text, with the tokens and colors of the design to choose from.

import { contrastRatio } from "../core/checks/contrast.ts";
import { allTokens, resolveColor } from "../core/design/tokens.ts";
import type { Editor } from "../core/editing/state.ts";
import { m } from "../paraglide/messages.js";
import { FIELD } from "./classes.ts";
import { documentColors, hexOr, recentColors, rememberColor } from "./colors.ts";
import { button, el } from "./dom.ts";
import { glyphButton } from "./glyphs.ts";

const CHIP =
  "color-chip size-4.5 p-0 border border-hairline rounded-sm cursor-pointer hover:outline-2 hover:outline-primary hover:outline-offset-1 focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-1";
const TOGGLE =
  "color-toggle flex-none grid place-items-center size-6 -my-0.5 -mr-1.75 -ml-0.75 bg-transparent text-muted p-0 [&_.glyph]:size-3 [&_.glyph]:[transition:rotate_0.16s_var(--ease-out)] aria-expanded:[&_.glyph]:rotate-180 hover:text-base-content";
const POPOVER =
  "color-popover hidden absolute top-[calc(100%_+_5px)] left-0 z-20 w-55 p-2.25 border border-base-300 rounded-lg bg-base-100 text-base-content shadow-island flex flex-col gap-2 panel-motion motion-safe:[--away:0_-4px] motion-safe:origin-top motion-safe:[&.hidden]:[scale:0.98] motion-safe:starting:[scale:0.98]";

function colorChip(editor: Editor, value: string, pick: (value: string) => void): HTMLButtonElement {
  const resolved = resolveColor(editor.doc, value);
  const chip = button(CHIP, "", () => pick(value), value === resolved ? value : `${value} · ${resolved}`);
  chip.setAttribute("aria-label", value);
  chip.dataset.color = value;
  chip.style.background = resolved === "none" ? "transparent" : hexOr(resolved, "#888888");
  return chip;
}

function contrastText(color: string): string {
  const white = contrastRatio(color, "#FFFFFF");
  const black = contrastRatio(color, "#000000");
  if (white === null || black === null) return m.field_contrast_choose();
  return m.field_contrast({ white: white.toFixed(1), black: black.toFixed(1) });
}

/** The colors to choose from, by where they come from, and how readable the current one is. */
function choices(editor: Editor, current: string, pick: (value: string) => void): HTMLElement[] {
  const group = (title: string, colors: string[]): HTMLElement[] => {
    if (colors.length === 0) return [];
    const row = el("div", "flex flex-wrap gap-1");
    row.append(...colors.map((color) => colorChip(editor, color, pick)));
    const box = el("div", "flex flex-col gap-1");
    box.append(el("div", "text-base-content text-sm font-semibold", title), row);
    return [box];
  };
  return [
    ...group(
      m.field_tokens(),
      Object.keys(allTokens(editor.doc)).map((name) => `@${name}`),
    ),
    ...group(m.field_recent(), recentColors()),
    ...group(m.field_used(), documentColors(editor)),
    el("div", "color-contrast pt-1.5 border-t border-t-base-300 text-muted text-xs leading-[1.35]", contrastText(resolveColor(editor.doc, current))),
  ];
}

export function colorField(editor: Editor, value: string, onChange: (value: string) => void): HTMLElement {
  const field = el("div", `${FIELD} relative`);
  const swatch = el("input");
  swatch.type = "color";
  swatch.value = hexOr(resolveColor(editor.doc, value), "#000000");
  swatch.setAttribute("aria-label", m.field_color());
  const text = el("input");
  text.type = "text";
  text.defaultValue = value;
  text.spellcheck = false;
  text.setAttribute("aria-label", m.field_color_value());
  const popover = el("div", POPOVER);
  const toggle = glyphButton(TOGGLE, "chevron", m.field_show_colors(), m.field_show_colors(), () => setOpen(popover.classList.contains("hidden")));
  toggle.setAttribute("aria-haspopup", "true");
  toggle.setAttribute("aria-expanded", "false");

  const markEmpty = (color: string): void => void field.classList.toggle("no-color", color === "none");
  const fillPopover = (): void => popover.replaceChildren(...choices(editor, text.value, commit));
  const setOpen = (isOpen: boolean): void => {
    popover.classList.toggle("hidden", !isOpen);
    field.classList.toggle("color-open", isOpen);
    toggle.setAttribute("aria-expanded", String(isOpen));
    if (isOpen) fillPopover();
  };
  const commit = (entered: string): void => {
    const next = entered.trim();
    if (!next) return;
    swatch.value = hexOr(resolveColor(editor.doc, next), swatch.value || "#000000");
    text.value = next;
    markEmpty(next);
    rememberColor(next);
    onChange(next);
    fillPopover();
  };

  markEmpty(value);
  swatch.addEventListener("input", () => commit(swatch.value));
  text.addEventListener("change", () => commit(text.value));
  field.append(swatch, text, toggle, popover);
  return field;
}
