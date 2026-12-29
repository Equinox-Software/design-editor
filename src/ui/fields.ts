// Labelled inputs, as the inspector and other panels show them.

import { resolveColor } from "../core/model.ts";
import type { Editor } from "../core/state.ts";
import { button, el } from "./dom.ts";
import { type Glyph, showGlyph } from "./glyphs.ts";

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
  const button = el("button", "ghost-btn");
  button.type = "button";
  button.textContent = label;
  button.title = title;
  button.addEventListener("click", onClick);
  return button;
}

export function colorField(editor: Editor, rawValue: string, onChange: (value: string) => void): HTMLElement {
  const wrap = el("label", "field");
  const swatch = document.createElement("input");
  swatch.type = "color";
  swatch.value = hexOr(resolveColor(editor.doc, rawValue), "#000000");
  swatch.setAttribute("aria-label", "Color");
  swatch.addEventListener("input", () => onChange(swatch.value));
  const text = document.createElement("input");
  text.type = "text";
  text.value = rawValue;
  text.spellcheck = false;
  text.addEventListener("change", () => onChange(text.value.trim()));
  wrap.append(swatch, text);
  return wrap;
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
  const action = button("ghost-btn", "", run);
  showGlyph(action, icon, label, title);
  return action;
}
