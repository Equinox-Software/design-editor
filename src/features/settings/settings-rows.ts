// One line of the settings page: what it is called, and what changes it.

import { m } from "../../paraglide/messages.js";
import { button, el } from "../../ui/dom.ts";
import { glyph, glyphButton } from "../../ui/glyphs.ts";
import type { Control, Row } from "./settings-sections.ts";
import { DEFAULT_SETTINGS, LIMITS, type Settings } from "./settings.ts";

export interface SettingsAccess {
  read(): Settings;
  set(values: Partial<Settings>): void;
}

type StoredControl = Exclude<Control, { kind: "element" } | { kind: "link" }>;
type Field = HTMLInputElement | HTMLSelectElement;

let ids = 0;

function fieldFor(control: StoredControl): Field {
  if (control.kind === "choice") {
    const select = el("select", "select select-sm");
    select.append(...control.options.map(({ id, label }) => Object.assign(el("option", "", label), { value: id })));
    return select;
  }
  const input = el("input", control.kind === "switch" ? "toggle toggle-sm" : "input input-sm");
  input.type = control.kind === "switch" ? "checkbox" : "number";
  if (control.kind === "switch") input.setAttribute("role", "switch");
  else {
    const [min, max] = LIMITS[control.key]!;
    Object.assign(input, { min: String(min), max: String(max) });
  }
  return input;
}

function valueOf(control: StoredControl, field: Field): boolean | number | string {
  if (control.kind === "switch") return (field as HTMLInputElement).checked;
  if (control.kind === "choice") return field.value;
  const [min, max] = LIMITS[control.key]!;
  return Math.min(max, Math.max(min, Math.round(Number(field.value)) || min));
}

function labelFor(text: string, hint: string | undefined, fieldId?: string): HTMLElement {
  const box = el("div", "settings-label");
  const name = el(fieldId ? "label" : "span", "settings-name", text);
  if (fieldId) name.setAttribute("for", fieldId);
  box.append(name);
  if (hint) {
    const small = el("small", "", hint);
    if (fieldId) small.id = `${fieldId}-hint`;
    box.append(small);
  }
  return box;
}

function linkRow({ label, hint }: Row, id: string, run: () => void): HTMLElement {
  const row = button("settings-row settings-link", "", run);
  row.dataset.link = id;
  row.append(labelFor(label, hint), glyph("next"));
  return row;
}

/** `changed` is told after every change, so that other rows can follow. */
export function settingRow(row: Row, { read, set }: SettingsAccess, changed: () => void): HTMLElement {
  const { label, hint, needs, control } = row;
  if (control.kind === "link") return linkRow(row, control.id, control.run);
  const box = el("div", "settings-row");
  const holder = el("div", "settings-control");
  if (control.kind === "element") {
    box.classList.toggle("wide", control.isWide === true);
    if (control.element.matches("select, input") && !control.element.hasAttribute("aria-label")) control.element.setAttribute("aria-label", label);
    holder.append(control.element);
    box.append(labelFor(label, hint), holder);
    return box;
  }

  const field = fieldFor(control);
  field.id = `setting-${++ids}`;
  field.setAttribute("aria-label", label);
  if (hint) field.setAttribute("aria-describedby", `${field.id}-hint`);
  const undo = glyphButton("btn btn-ghost btn-square btn-sm settings-undo", "restore", m.settings_reset_one({ label }), m.settings_reset_one({ label }), () => {
    set({ [control.key]: DEFAULT_SETTINGS[control.key] });
    field.focus();
    changed();
  });
  const sync = (): void => {
    const settings = read();
    const value = settings[control.key];
    if (control.kind === "switch") (field as HTMLInputElement).checked = value as boolean;
    else field.value = String(value);
    field.disabled = needs ? !needs.some((key) => settings[key]) : false;
    box.classList.toggle("off", field.disabled);
    undo.hidden = value === DEFAULT_SETTINGS[control.key];
  };
  field.addEventListener("change", () => {
    set({ [control.key]: valueOf(control, field) });
    changed();
  });
  box.addEventListener("settings-sync", sync);
  sync();
  holder.append(undo, field);
  if (control.kind === "number") holder.append(el("span", "settings-unit", control.unit));
  box.append(labelFor(label, hint, field.id), holder);
  return box;
}
