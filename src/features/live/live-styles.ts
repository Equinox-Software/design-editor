// The styles of the element picked in the live page, and the list of all changes.

import { m } from "../../paraglide/messages.js";
import { LIVE_STYLE_GROUPS, type LiveElementInfo, type LiveOverride, type LiveStyleProp } from "../../shared/live-protocol.ts";
import { button, el } from "../../ui/dom.ts";
import { showGlyph } from "../../ui/glyphs.ts";

/** "#rrggbb" for a CSS color the color input understands, else null. */
export function toHexColor(value: string): string | null {
  const trimmed = value.trim();
  const rgb = trimmed.match(/^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
  if (rgb) {
    const hex = (part: string): string => Math.min(255, Number(part)).toString(16).padStart(2, "0");
    return `#${hex(rgb[1])}${hex(rgb[2])}${hex(rgb[3])}`;
  }
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
    const [r, g, b] = trimmed.slice(1);
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return null;
}

export interface StylePanelElements {
  selection: HTMLElement;
  controls: HTMLElement;
  overrides: HTMLElement;
  copyCss: HTMLButtonElement;
  resetAll: HTMLButtonElement;
}

export interface StylePanel {
  readonly overrides: LiveOverride[];
  select(info: LiveElementInfo | null, styles: Record<string, string>, overrides: LiveOverride[]): void;
  update(overrides: LiveOverride[]): void;
  /** Forgets the page. */
  clear(): void;
}

interface StyleChanges {
  apply(prop: string, value: string): void;
  clear(prop: string, selector?: string): void;
}

const clearButton = (title: string, clear: () => void): HTMLButtonElement =>
  button(
    "live-clear bg-transparent text-muted cursor-pointer text-base leading-none py-0.5 px-1 rounded-sm hover:text-error hover:bg-base-200",
    "×",
    clear,
    title,
  );

function textInput(label: { placeholder: string; name?: string }): HTMLInputElement {
  const input = el("input", "input input-xs");
  input.type = "text";
  input.placeholder = label.placeholder;
  input.spellcheck = false;
  if (label.name) input.setAttribute("aria-label", label.name);
  return input;
}

/** The picked element: its tag, size and path. */
function describe(info: LiveElementInfo): HTMLElement[] {
  const head = el(
    "div",
    "flex items-baseline justify-between gap-2 text-base-content font-mono text-sm [&_strong]:font-semibold [&_strong]:overflow-hidden [&_strong]:text-ellipsis [&_strong]:whitespace-nowrap",
  );
  head.append(
    el("strong", "", `<${info.tag}${info.id ? `#${info.id}` : ""}${info.classes.map((name) => `.${name}`).join("")}>`),
    el("span", "flex-none text-muted text-xs", `${Math.round(info.rect.w)} × ${Math.round(info.rect.h)}`),
  );
  const path = el("code", "block mt-0.5 text-primary font-mono text-xs truncate", info.selector);
  path.title = info.text;
  return [head, path];
}

/** One property of the picked element. The input stays empty and shows the computed value until it is changed. */
function styleRow(
  { prop, label, kind }: LiveStyleProp,
  computed: string,
  override: LiveOverride | undefined,
  selector: string,
  changes: StyleChanges,
): HTMLElement {
  const row = el(
    "div",
    "grid grid-cols-[82px_minmax(0,1fr)_auto_auto] items-center gap-1.25 py-px px-0 [&_label]:text-xs [&_label]:text-muted [&_label]:overflow-hidden [&_label]:text-ellipsis [&_label]:whitespace-nowrap [&_input[type=text]]:font-mono [&_input[type=color]]:size-5 [&_input[type=color]]:p-0 [&_input[type=color]]:border [&_input[type=color]]:border-base-300 [&_input[type=color]]:rounded-sm [&_input[type=color]]:bg-transparent",
  );
  row.dataset.prop = prop;
  const input = textInput({ placeholder: computed || "auto" });
  input.value = override?.value ?? "";
  input.addEventListener("input", () => changes.apply(prop, input.value));
  row.append(el("label", "", label), input);
  if (kind === "color") {
    const swatch = el("input");
    swatch.type = "color";
    swatch.value = toHexColor(override?.value ?? computed) ?? "#000000";
    swatch.addEventListener("input", () => {
      input.value = swatch.value;
      changes.apply(prop, swatch.value);
    });
    row.appendChild(swatch);
  }
  const clear = clearButton(m.live_style_clear({ property: prop }), () => changes.clear(prop, selector));
  clear.classList.toggle("hidden", !override);
  row.appendChild(clear);
  return row;
}

/** Sets a property that has no row. */
function customStyleForm(changes: StyleChanges): HTMLFormElement {
  const form = el("form", "[&_input]:font-mono grid grid-cols-[1fr_1fr_auto] gap-1.25 mt-3");
  const prop = textInput({ placeholder: m.live_property(), name: m.live_property_label() });
  const value = textInput({ placeholder: m.live_value(), name: m.live_value_label() });
  const add = el("button", "btn btn-outline btn-xs");
  add.type = "submit";
  showGlyph(add, "check", m.live_style_set());
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = prop.value.trim();
    if (!name) return;
    changes.apply(name, value.value.trim());
    prop.value = "";
    value.value = "";
  });
  form.append(prop, value, add);
  return form;
}

function overrideGroup(selector: string, overrides: LiveOverride[], changes: StyleChanges): HTMLElement {
  const group = el("div", "live-override-group mb-2");
  group.append(el("code", "block mb-0.5 text-primary font-mono text-xs truncate", selector));
  for (const { prop, value } of overrides) {
    const chip = el(
      "div",
      "live-override flex items-center justify-between gap-1.5 py-px px-0 font-mono text-xs text-base-content [&_span]:overflow-hidden [&_span]:text-ellipsis [&_span]:whitespace-nowrap",
    );
    chip.append(
      el("span", "", `${prop}: ${value}`),
      clearButton(m.live_change_remove(), () => changes.clear(prop, selector)),
    );
    group.append(chip);
  }
  return group;
}

export function createStylePanel(elements: StylePanelElements, changes: StyleChanges): StylePanel {
  let selection: { info: LiveElementInfo; styles: Record<string, string> } | null = null;
  let applied: LiveOverride[] = [];
  const rows = new Map<string, HTMLElement>();

  const overriddenFor = (prop: string): LiveOverride | undefined =>
    applied.find((override) => override.prop === prop && override.selector === selection?.info.selector);

  const syncRows = (): void => {
    for (const [prop, row] of rows) {
      const override = overriddenFor(prop);
      row.querySelector(".live-clear")?.classList.toggle("hidden", !override);
      const input = row.querySelector<HTMLInputElement>("input[type=text]");
      if (input && document.activeElement !== input) input.value = override?.value ?? "";
    }
  };

  const renderOverrides = (): void => {
    elements.copyCss.disabled = applied.length === 0;
    elements.resetAll.disabled = applied.length === 0;
    const groups = Map.groupBy(applied, ({ selector }) => selector);
    elements.overrides.replaceChildren(
      ...(applied.length === 0
        ? [el("div", "empty-note pt-0.5 pb-1.5 px-1.5 text-muted text-sm leading-[1.5]", m.live_no_changes())]
        : [...groups].map(([selector, overrides]) => overrideGroup(selector, overrides, changes))),
    );
  };

  const renderSelection = (): void => {
    elements.controls.replaceChildren();
    rows.clear();
    if (!selection) {
      elements.selection.textContent = m.live_selection_hint();
      return;
    }
    const { info, styles } = selection;
    elements.selection.replaceChildren(...describe(info));
    for (const { title, props } of LIVE_STYLE_GROUPS) {
      for (const property of props)
        rows.set(property.prop, styleRow(property, styles[property.prop] ?? "", overriddenFor(property.prop), info.selector, changes));
      elements.controls.append(el("div", "mt-2.5 mb-1 mx-0 text-base-content text-sm font-semibold", title), ...props.map(({ prop }) => rows.get(prop)!));
    }
    elements.controls.append(customStyleForm(changes));
  };

  return {
    get overrides() {
      return applied;
    },
    select(info, styles, overrides) {
      applied = overrides;
      selection = info ? { info, styles } : null;
      renderSelection();
      renderOverrides();
    },
    update(overrides) {
      applied = overrides;
      syncRows();
      renderOverrides();
    },
    clear() {
      applied = [];
      selection = null;
      renderSelection();
      elements.overrides.replaceChildren();
      elements.copyCss.disabled = true;
      elements.resetAll.disabled = true;
    },
  };
}
