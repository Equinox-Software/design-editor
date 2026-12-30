// Labelled inputs, as the inspector and other panels show them.

import { contrastRatio } from "../core/checks/contrast.ts";
import { m } from "../paraglide/messages.js";
import type { Editor } from "../core/editing/state.ts";
import { safeLocalStorage, type StorageLike } from "../platform/design-storage.ts";
import { FIELD, SEGMENTS } from "./classes.ts";
import { button, el } from "./dom.ts";
import { glyph, glyphButton, showGlyph, type Glyph } from "./glyphs.ts";
import { makeAdjustable } from "./number-input.ts";
import { allTokens, resolveColor } from "../core/design/tokens.ts";
import { walkNodes } from "../core/design/tree.ts";

export function iconButton(className: string, label: string, glyph: string): HTMLButtonElement {
  const button = el("button", className);
  button.type = "button";
  button.setAttribute("aria-label", label);
  button.title = label;
  button.textContent = glyph;
  return button;
}

export function hexOr(value: string, fallback: string): string {
  return /^#[0-9a-f]{6}/i.test(value) ? value.slice(0, 7) : fallback;
}

export function numberField(label: string, value: number, onCommit: (value: number) => void, suffix = ""): HTMLElement {
  const wrap = el("label", FIELD);
  const span = el("span");
  span.textContent = label;
  const input = document.createElement("input");
  input.type = "number";
  input.defaultValue = String(Math.round(value * 100) / 100);
  const commit = (): void => {
    const parsed = Number(input.value);
    if (input.value.trim() !== "" && !Number.isNaN(parsed)) onCommit(parsed);
    else input.value = input.defaultValue;
  };
  input.addEventListener("change", commit);
  makeAdjustable(span, input, commit);
  wrap.append(span, input);
  if (suffix) {
    const unit = el("span");
    unit.textContent = suffix;
    wrap.append(unit);
  }
  return wrap;
}

export function optionalNumberField(label: string, value: number | undefined, onCommit: (value: number | undefined) => void): HTMLElement {
  const wrap = el("label", FIELD);
  const span = el("span");
  span.textContent = label;
  const input = document.createElement("input");
  input.type = "number";
  input.placeholder = m.ui_field_auto();
  input.min = "0";
  input.defaultValue = value === undefined ? "" : String(Math.round(value * 100) / 100);
  const commit = (): void => {
    if (input.value.trim() === "") {
      onCommit(undefined);
      return;
    }
    const parsed = Number(input.value);
    if (!Number.isNaN(parsed)) onCommit(parsed);
  };
  input.addEventListener("change", commit);
  makeAdjustable(span, input, commit);
  wrap.append(span, input);
  return wrap;
}

export function labeledSelect(label: string, options: Array<[string, string]>, value: string, onChange: (value: string) => void): HTMLElement {
  const wrap = selectField(label, options, value, onChange);
  const span = el("span");
  span.textContent = label;
  wrap.prepend(span);
  return wrap;
}

export function stepInput(field: HTMLElement, step: string): HTMLElement {
  const input = field.querySelector("input");
  if (input) input.step = step;
  return field;
}

/** The values a number field takes when it is dragged or stepped. */
export function inRange(field: HTMLElement, min: number, max?: number): HTMLElement {
  const input = field.querySelector("input");
  if (input) input.min = String(min);
  if (input && max !== undefined) input.max = String(max);
  return field;
}

/** An opacity between 0 and 1, shown in percent. */
export function opacityField(value: number, onCommit: (value: number) => void): HTMLElement {
  return inRange(
    numberField(m.ui_field_opacity(), value * 100, (percent) => onCommit(Math.min(1, Math.max(0, percent / 100))), "%"),
    0,
    100,
  );
}

export interface Choice<T extends string> {
  value: T;
  label: string;
  icon?: Glyph;
}

/** A few choices side by side, as words or as icons. */
export function segmented<T extends string>(name: string, choices: ReadonlyArray<Choice<T>>, value: T, onChange: (value: T) => void): HTMLElement {
  const seg = el("div", SEGMENTS);
  seg.setAttribute("role", "group");
  seg.setAttribute("aria-label", name);
  for (const choice of choices) {
    const option = button(choice.value === value ? "active" : "", choice.icon ? "" : choice.label, () => onChange(choice.value));
    if (choice.icon) showGlyph(option, choice.icon, choice.label);
    option.setAttribute("aria-pressed", String(choice.value === value));
    seg.append(option);
  }
  return seg;
}

export function ghostButton(label: string, title: string, onClick: () => void): HTMLButtonElement {
  const button = el("button", "btn btn-outline btn-sm");
  button.type = "button";
  button.textContent = label;
  button.title = title;
  button.addEventListener("click", onClick);
  return button;
}

const RECENT_COLORS_KEY = "slate.recent-colors";
const RECENT_LIMIT = 8;
const USED_LIMIT = 12;
const COLOR_VALUE = /^(?:#[0-9a-f]{3,8}|@[\w-]+)$/i;
let sessionRecentColors: string[] = [];

/** Recently picked color values (tokens or hex), newest first. */
export function recentColors(storage: StorageLike | null = safeLocalStorage()): string[] {
  try {
    const parsed = JSON.parse(storage?.getItem(RECENT_COLORS_KEY) ?? "null") as unknown;
    if (Array.isArray(parsed)) {
      const saved = parsed.filter((value): value is string => typeof value === "string" && COLOR_VALUE.test(value));
      if (saved.length > 0) sessionRecentColors = saved.slice(0, RECENT_LIMIT);
    }
  } catch {
    // Keep the in-memory list when storage is unavailable or broken.
  }
  return [...sessionRecentColors];
}

/** Remembers a color for the recent swatches; returns the updated list. */
export function rememberColor(value: string, storage: StorageLike | null = safeLocalStorage()): string[] {
  const trimmed = value.trim();
  if (!COLOR_VALUE.test(trimmed)) return recentColors(storage);
  const next = [trimmed, ...sessionRecentColors.filter((entry) => entry !== trimmed)].slice(0, RECENT_LIMIT);
  sessionRecentColors = next;
  try {
    storage?.setItem(RECENT_COLORS_KEY, JSON.stringify(next));
  } catch {
    // The picker still works for this session.
  }
  return [...next];
}

/** Distinct plain colors used by the layers of the document, common first occurrences first. */
export function documentColors(editor: Editor): string[] {
  const found: string[] = [];
  const add = (value: string | undefined): void => {
    if (!value || value === "none" || value.startsWith("@")) return;
    const resolved = resolveColor(editor.doc, value);
    if (/^#[0-9a-f]{6}/i.test(resolved) && !found.includes(resolved)) found.push(resolved);
  };
  walkNodes(editor.doc.root, (node) => {
    add(node.fill);
    if (node.type === "text" || node.type === "icon") add(node.textColor);
    add(node.border?.color);
    for (const run of node.runs ?? []) add(run.color);
  });
  return found.slice(0, USED_LIMIT);
}

function colorSwatch(value: string, label: string, editor: Editor, onPick: (value: string) => void): HTMLButtonElement {
  const chip = button(
    "color-chip size-4.5 p-0 border border-hairline rounded-sm cursor-pointer hover:outline-2 hover:outline-primary hover:outline-offset-1 focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-1",
    "",
    () => onPick(value),
  );
  chip.setAttribute("aria-label", label);
  chip.dataset.color = value;
  const resolved = resolveColor(editor.doc, value);
  chip.style.background = resolved === "none" ? "transparent" : hexOr(resolved, "#888888");
  chip.title = value === resolved ? value : `${label} · ${resolved}`;
  return chip;
}

export function colorField(editor: Editor, rawValue: string, onChange: (value: string) => void): HTMLElement {
  const wrap = el(
    "div",
    "field flex items-center gap-1.25 bg-base-200 rounded-lg min-h-7 py-0.75 px-2 text-sm min-w-0 hover:bg-row-hover focus-within:bg-base-100 focus-within:shadow-[0_0_0_1.5px_color-mix(in_srgb,var(--accent)_62%,transparent)] [&>span]:text-muted [&>span]:text-xs [&>span]:flex-none [&_input]:border-0 [&_input]:bg-transparent [&_input]:w-full [&_input]:min-w-0 [&_input]:text-sm [&_input]:py-px [&_input]:px-0 [&_input]:outline-none [&_input[type=color]]:size-4 [&_input[type=color]]:p-0 [&_input[type=color]]:border-0 [&_input[type=color]]:rounded-sm [&_input[type=color]]:bg-transparent [&_input[type=color]]:flex-none [&_input[type=color]]:cursor-pointer [&_input[type=color]::-webkit-color-swatch-wrapper]:p-0 [&_input[type=color]::-webkit-color-swatch]:border [&_input[type=color]::-webkit-color-swatch]:border-hairline [&_input[type=color]::-webkit-color-swatch]:rounded-sm [&_input[type=number]]:[appearance:textfield] [&_input[type=number]]:tabular-nums [&_input[type=number]::-webkit-inner-spin-button]:hidden [&_select]:border-0 [&_select]:bg-transparent [&_select]:text-sm [&_select]:w-full [&_select]:outline-none pointer-coarse:py-1.75 pointer-coarse:px-2 pointer-coarse:[&_input]:text-lg pointer-coarse:[&_select]:text-lg relative",
  );
  wrap.classList.toggle("no-color", rawValue === "none");
  const swatch = document.createElement("input");
  swatch.type = "color";
  swatch.value = hexOr(resolveColor(editor.doc, rawValue), "#000000");
  swatch.setAttribute("aria-label", m.field_color());
  const text = document.createElement("input");
  text.type = "text";
  text.defaultValue = rawValue;
  text.spellcheck = false;
  text.setAttribute("aria-label", m.field_color_value());
  const toggle = glyphButton(
    "color-toggle flex-none grid place-items-center size-6 -my-0.5 -mr-1.75 -ml-0.75 bg-transparent text-muted p-0 [&_.glyph]:size-3 [&_.glyph]:[transition:rotate_0.16s_var(--ease-out)] aria-expanded:[&_.glyph]:rotate-180 hover:text-base-content",
    "chevron",
    m.field_show_colors(),
    m.field_show_colors(),
    () => {},
  );
  toggle.setAttribute("aria-haspopup", "true");
  toggle.setAttribute("aria-expanded", "false");
  const popover = el(
    "div",
    "color-popover hidden absolute top-[calc(100%_+_5px)] left-0 z-20 w-55 p-2.25 border border-base-300 rounded-lg bg-base-100 text-base-content shadow-island flex flex-col gap-2 panel-motion motion-safe:[--away:0_-4px] motion-safe:origin-top motion-safe:[&.hidden]:[scale:0.98] motion-safe:starting:[scale:0.98]",
  );
  const commit = (value: string): void => {
    const next = value.trim();
    if (!next) return;
    swatch.value = hexOr(resolveColor(editor.doc, next), swatch.value || "#000000");
    text.value = next;
    wrap.classList.toggle("no-color", next === "none");
    rememberColor(next);
    onChange(next);
    fillPopover();
  };
  swatch.addEventListener("input", () => commit(swatch.value));
  text.addEventListener("change", () => commit(text.value));
  const fillPopover = (): void => {
    popover.replaceChildren();
    const addGroup = (title: string, chips: HTMLButtonElement[]): void => {
      if (chips.length === 0) return;
      const group = el("div", "flex flex-col gap-1");
      const head = el("div", "text-base-content text-sm font-semibold");
      head.textContent = title;
      const row = el("div", "flex flex-wrap gap-1");
      row.append(...chips);
      group.append(head, row);
      popover.appendChild(group);
    };
    const tokenNames = Object.keys(allTokens(editor.doc));
    addGroup(
      m.field_tokens(),
      tokenNames.map((name) => colorSwatch(`@${name}`, `@${name}`, editor, commit)),
    );
    addGroup(
      m.field_recent(),
      recentColors().map((value) => colorSwatch(value, value, editor, commit)),
    );
    addGroup(
      m.field_used(),
      documentColors(editor).map((value) => colorSwatch(value, value, editor, commit)),
    );
    const resolved = resolveColor(editor.doc, text.value);
    const onWhite = contrastRatio(resolved, "#FFFFFF");
    const onBlack = contrastRatio(resolved, "#000000");
    const hint = el("div", "color-contrast pt-1.5 border-t border-t-base-300 text-muted text-xs leading-[1.35]");
    hint.textContent =
      onWhite !== null && onBlack !== null ? m.field_contrast({ white: onWhite.toFixed(1), black: onBlack.toFixed(1) }) : m.field_contrast_choose();
    popover.appendChild(hint);
  };
  toggle.addEventListener("click", () => {
    const open = popover.classList.contains("hidden");
    popover.classList.toggle("hidden", !open);
    wrap.classList.toggle("color-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    if (open) fillPopover();
  });
  wrap.append(swatch, text, toggle, popover);
  return wrap;
}

/** A choice without a visible label; `name` is what a screen reader calls it. */
export function selectField(name: string, options: Array<[string, string]>, value: string, onChange: (value: string) => void): HTMLElement {
  const wrap = el("label", FIELD);
  const select = document.createElement("select");
  select.setAttribute("aria-label", name);
  for (const [optionValue, label] of options) {
    const option = document.createElement("option");
    option.value = optionValue;
    option.textContent = label;
    if (optionValue === value) option.selected = true;
    select.appendChild(option);
  }
  select.addEventListener("change", () => onChange(select.value));
  wrap.appendChild(select);
  return wrap;
}

const SECTIONS_KEY = "slate.inspector.sections";
let openSections: Record<string, boolean> | null = null;

function sectionStates(storage: StorageLike | null = safeLocalStorage()): Record<string, boolean> {
  if (openSections) return openSections;
  try {
    openSections = (JSON.parse(storage?.getItem(SECTIONS_KEY) ?? "null") as Record<string, boolean> | null) ?? {};
  } catch {
    openSections = {};
  }
  return openSections;
}

function rememberSection(title: string, isOpen: boolean): void {
  const states = { ...sectionStates(), [title]: isOpen };
  openSections = states;
  try {
    safeLocalStorage()?.setItem(SECTIONS_KEY, JSON.stringify(states));
  } catch {
    // It stays as it is until the page is closed.
  }
}

/**
 * A part of the inspector that can be folded away; it stays the way it was
 * left. `hint` tells what is set in it while it is closed.
 */
export function section(container: HTMLElement, title: string, options: { open?: boolean; hint?: string } = {}): HTMLElement {
  const box = el("details", "insp-section [.insp-section+&]:border-t [.insp-section+&]:border-t-base-300");
  box.dataset.section = title;
  box.open = sectionStates()[title] ?? options.open ?? true;
  const head = el(
    "summary",
    "insp-section-head flex items-center gap-2 py-2.25 px-3 cursor-pointer list-none select-none [&::-webkit-details-marker]:hidden focus-visible:-outline-offset-3 [&_.glyph]:flex-none [&_.glyph]:size-3.25 [&_.glyph]:ml-auto [&_.glyph]:text-muted [&_.glyph]:opacity-60 [&_.glyph]:-rotate-90 [&_.glyph]:[transition:rotate_0.16s_var(--ease-out)] [.insp-section[open]>&]:[&_.glyph]:rotate-0 hover:[&_.glyph]:opacity-100",
  );
  head.append(el("span", "insp-section-title flex-none text-base-content text-sm font-semibold", title));
  if (options.hint) head.append(el("span", "min-w-0 text-muted text-xs truncate [.insp-section[open]>.insp-section-head_&]:hidden", options.hint));
  head.append(glyph("chevron"));
  head.addEventListener("click", () => rememberSection(title, !box.open));
  const body = el("div", "flex flex-col gap-1.5 pt-0 pb-3 px-3");
  box.append(head, body);
  container.append(box);
  return body;
}

export function textField(label: string, value: string, onCommit: (value: string) => void, placeholder = ""): HTMLElement {
  const wrap = el("label", FIELD);
  const span = el("span");
  span.textContent = label;
  const input = document.createElement("input");
  input.defaultValue = value;
  input.placeholder = placeholder;
  input.spellcheck = false;
  input.addEventListener("change", () => onCommit(input.value));
  wrap.append(span, input);
  return wrap;
}

export function checkboxField(label: string, checked: boolean, onChange: (value: boolean) => void): HTMLElement {
  const wrap = el(
    "label",
    "field checkbox-field flex items-center gap-1.25 bg-base-200 rounded-lg min-h-7 py-0.75 px-2 text-sm min-w-0 hover:bg-row-hover focus-within:bg-base-100 focus-within:shadow-[0_0_0_1.5px_color-mix(in_srgb,var(--accent)_62%,transparent)] [&>span]:text-muted [&>span]:text-xs [&>span]:flex-none [&_input]:border-0 [&_input]:bg-transparent [&_input]:min-w-0 [&_input]:text-sm [&_input]:py-px [&_input]:px-0 [&_input]:outline-none [&_input[type=color]]:size-4 [&_input[type=color]]:p-0 [&_input[type=color]]:border-0 [&_input[type=color]]:rounded-sm [&_input[type=color]]:bg-transparent [&_input[type=color]]:flex-none [&_input[type=color]]:cursor-pointer [&_input[type=color]::-webkit-color-swatch-wrapper]:p-0 [&_input[type=color]::-webkit-color-swatch]:border [&_input[type=color]::-webkit-color-swatch]:border-hairline [&_input[type=color]::-webkit-color-swatch]:rounded-sm [&_input[type=number]]:[appearance:textfield] [&_input[type=number]]:tabular-nums [&_input[type=number]::-webkit-inner-spin-button]:hidden [&_select]:border-0 [&_select]:bg-transparent [&_select]:text-sm [&_select]:w-full [&_select]:outline-none pointer-coarse:py-1.75 pointer-coarse:px-2 pointer-coarse:[&_input]:text-lg pointer-coarse:[&_select]:text-lg cursor-pointer [&_input]:w-auto [&_input]:flex-none [.share-dialog_&]:flex [.share-dialog_&]:items-center [.share-dialog_&]:gap-1.75 [.share-dialog_&]:text-base",
  );
  const input = document.createElement("input");
  input.type = "checkbox";
  input.checked = checked;
  input.addEventListener("change", () => onChange(input.checked));
  const span = el("span");
  span.textContent = label;
  wrap.append(input, span);
  return wrap;
}

/** A button that shows an icon instead of its label. */
export function glyphAction(icon: Glyph, label: string, title: string, run: () => void): HTMLButtonElement {
  const action = button("btn btn-outline btn-sm", "", run);
  showGlyph(action, icon, label, title);
  return action;
}
