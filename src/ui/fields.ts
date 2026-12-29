// Labelled inputs, as the inspector and other panels show them.

import { contrastRatio } from "../core/checks.ts";
import { m } from "../paraglide/messages.js";
import { allTokens, resolveColor, walkNodes } from "../core/model.ts";
import type { Editor } from "../core/state.ts";
import { safeLocalStorage, type StorageLike } from "../platform/design-storage.ts";
import { button, el } from "./dom.ts";
import { showGlyph, type Glyph } from "./glyphs.ts";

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
  const wrap = el("label", "field");
  const span = el("span");
  span.textContent = label;
  const input = document.createElement("input");
  input.type = "number";
  input.value = String(Math.round(value * 100) / 100);
  input.addEventListener("change", () => {
    const parsed = Number(input.value);
    if (!Number.isNaN(parsed)) onCommit(parsed);
  });
  wrap.append(span, input);
  if (suffix) {
    const unit = el("span");
    unit.textContent = suffix;
    wrap.append(unit);
  }
  return wrap;
}

export function optionalNumberField(label: string, value: number | undefined, onCommit: (value: number | undefined) => void): HTMLElement {
  const wrap = el("label", "field");
  const span = el("span");
  span.textContent = label;
  const input = document.createElement("input");
  input.type = "number";
  input.placeholder = "auto";
  input.value = value === undefined ? "" : String(Math.round(value * 100) / 100);
  input.addEventListener("change", () => {
    if (input.value.trim() === "") {
      onCommit(undefined);
      return;
    }
    const parsed = Number(input.value);
    if (!Number.isNaN(parsed)) onCommit(parsed);
  });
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
  const chip = button("color-chip", label, () => onPick(value));
  chip.dataset.color = value;
  const resolved = resolveColor(editor.doc, value);
  chip.style.background = resolved === "none" ? "transparent" : hexOr(resolved, "#888888");
  chip.title = value === resolved ? value : `${label} · ${resolved}`;
  return chip;
}

export function colorField(editor: Editor, rawValue: string, onChange: (value: string) => void): HTMLElement {
  const wrap = el("div", "field color-field");
  const swatch = document.createElement("input");
  swatch.type = "color";
  swatch.value = hexOr(resolveColor(editor.doc, rawValue), "#000000");
  swatch.setAttribute("aria-label", "Color");
  const text = document.createElement("input");
  text.type = "text";
  text.value = rawValue;
  text.spellcheck = false;
  text.setAttribute("aria-label", "Color value or token");
  const toggle = docButton("color-toggle", "Show colors and tokens", "▾");
  toggle.setAttribute("aria-haspopup", "true");
  toggle.setAttribute("aria-expanded", "false");
  const popover = el("div", "color-popover hidden");
  const commit = (value: string): void => {
    const next = value.trim();
    if (!next) return;
    swatch.value = hexOr(resolveColor(editor.doc, next), swatch.value || "#000000");
    text.value = next;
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
      const group = el("div", "color-group");
      const head = el("div", "color-group-title");
      head.textContent = title;
      const row = el("div", "color-chips");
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
    const hint = el("div", "color-contrast");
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

function docButton(className: string, label: string, text: string): HTMLButtonElement {
  const element = button(className, "", () => {});
  element.type = "button";
  element.textContent = text;
  element.title = label;
  element.setAttribute("aria-label", label);
  return element;
}

/** A choice without a visible label; `name` is what a screen reader calls it. */
export function selectField(name: string, options: Array<[string, string]>, value: string, onChange: (value: string) => void): HTMLElement {
  const wrap = el("label", "field");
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

export function section(container: HTMLElement, title?: string): HTMLElement {
  const box = el("div", "insp-section");
  if (title) {
    const head = el("div", "insp-section-title");
    head.textContent = title;
    box.appendChild(head);
  }
  container.appendChild(box);
  return box;
}

export function textField(label: string, value: string, onCommit: (value: string) => void, placeholder = ""): HTMLElement {
  const wrap = el("label", "field");
  const span = el("span");
  span.textContent = label;
  const input = document.createElement("input");
  input.value = value;
  input.placeholder = placeholder;
  input.spellcheck = false;
  input.addEventListener("change", () => onCommit(input.value));
  wrap.append(span, input);
  return wrap;
}

export function checkboxField(label: string, checked: boolean, onChange: (value: boolean) => void): HTMLElement {
  const wrap = el("label", "field checkbox-field");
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
