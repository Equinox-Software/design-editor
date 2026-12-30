// Labelled inputs, as the inspector and other panels show them.

import { m } from "../paraglide/messages.js";
import { CHECKBOX_FIELD, FIELD, SEGMENTS } from "./classes.ts";
import { button, el, option } from "./dom.ts";
import { type Glyph, showGlyph } from "./glyphs.ts";
import { makeAdjustable } from "./number-input.ts";

/** Two fields side by side. */
export function fieldPair(...fields: HTMLElement[]): HTMLElement {
  const row = el("div", "grid grid-cols-[1fr_1fr] gap-1.5");
  row.append(...fields);
  return row;
}

const rounded = (value: number): string => String(Math.round(value * 100) / 100);

function labelled(label: string, input: HTMLElement): HTMLElement {
  const field = el("label", FIELD);
  field.append(el("span", "", label), input);
  return field;
}

/** A number that also changes by dragging its label. */
function adjustable(label: string, input: HTMLInputElement, commit: () => void): HTMLElement {
  input.type = "number";
  input.addEventListener("change", commit);
  const field = labelled(label, input);
  makeAdjustable(field.querySelector("span")!, input, commit);
  return field;
}

export function numberField(label: string, value: number, onCommit: (value: number) => void, suffix = ""): HTMLElement {
  const input = el("input");
  input.defaultValue = rounded(value);
  const field = adjustable(label, input, () => {
    const parsed = Number(input.value);
    if (input.value.trim() !== "" && !Number.isNaN(parsed)) onCommit(parsed);
    else input.value = input.defaultValue;
  });
  if (suffix) field.append(el("span", "", suffix));
  return field;
}

export function optionalNumberField(label: string, value: number | undefined, onCommit: (value: number | undefined) => void): HTMLElement {
  const input = el("input");
  input.placeholder = m.ui_field_auto();
  input.min = "0";
  input.defaultValue = value === undefined ? "" : rounded(value);
  return adjustable(label, input, () => {
    const parsed = input.value.trim() === "" ? undefined : Number(input.value);
    if (!Number.isNaN(parsed)) onCommit(parsed);
  });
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

export function textField(label: string, value: string, onCommit: (value: string) => void, placeholder = ""): HTMLElement {
  const input = el("input");
  input.defaultValue = value;
  input.placeholder = placeholder;
  input.spellcheck = false;
  input.addEventListener("change", () => onCommit(input.value));
  return labelled(label, input);
}

/** Offers values for a text field while somebody types; `id` names the list on the page. */
export function suggest(field: HTMLElement, id: string, values: readonly string[]): HTMLElement {
  const list = el("datalist");
  list.id = id;
  list.append(...values.map((value) => option(value, "")));
  field.querySelector("input")?.setAttribute("list", id);
  field.append(list);
  return field;
}

export function checkboxField(label: string, checked: boolean, onChange: (value: boolean) => void): HTMLElement {
  const input = el("input");
  input.type = "checkbox";
  input.checked = checked;
  input.addEventListener("change", () => onChange(input.checked));
  const field = el("label", CHECKBOX_FIELD);
  field.append(input, el("span", "", label));
  return field;
}

/** A choice without a visible label; `name` is what a screen reader calls it. */
export function selectField(name: string, options: Array<[string, string]>, value: string, onChange: (value: string) => void): HTMLElement {
  const select = el("select");
  select.setAttribute("aria-label", name);
  for (const [id, label] of options) {
    const entry = option(id, label);
    if (id === value) entry.selected = true;
    select.append(entry);
  }
  select.addEventListener("change", () => onChange(select.value));
  const field = el("label", FIELD);
  field.append(select);
  return field;
}

export function labeledSelect(label: string, options: Array<[string, string]>, value: string, onChange: (value: string) => void): HTMLElement {
  const field = selectField(label, options, value, onChange);
  field.prepend(el("span", "", label));
  return field;
}

export interface Choice<T extends string> {
  value: T;
  label: string;
  icon?: Glyph;
}

/** A few choices side by side, as words or as icons. */
export function segmented<T extends string>(name: string, choices: ReadonlyArray<Choice<T>>, value: T, onChange: (value: T) => void): HTMLElement {
  const group = el("div", SEGMENTS);
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", name);
  for (const choice of choices) {
    const node = button(choice.value === value ? "active" : "", choice.icon ? "" : choice.label, () => onChange(choice.value));
    if (choice.icon) showGlyph(node, choice.icon, choice.label);
    node.setAttribute("aria-pressed", String(choice.value === value));
    group.append(node);
  }
  return group;
}

export const ghostButton = (label: string, title: string, run: () => void): HTMLButtonElement => button("btn btn-outline btn-sm", label, run, title);
