// The styles of the element picked in the live page, and the list of all changes.

import { m } from "../../paraglide/messages.js";
import { LIVE_STYLE_GROUPS, type LiveElementInfo, type LiveOverride } from "../../shared/live-protocol.ts";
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

export function createStylePanel(
  elements: StylePanelElements,
  changes: { apply(prop: string, value: string): void; clear(prop: string, selector?: string): void },
): StylePanel {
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
    elements.overrides.replaceChildren();
    if (applied.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-note pt-0.5 pb-1.5 px-1.5 text-muted text-sm leading-[1.5]";
      empty.textContent = m.live_no_changes();
      elements.overrides.appendChild(empty);
      return;
    }
    const groups = new Map<string, LiveOverride[]>();
    for (const override of applied) {
      const list = groups.get(override.selector) ?? [];
      list.push(override);
      groups.set(override.selector, list);
    }
    for (const [selector, list] of groups) {
      const group = document.createElement("div");
      group.className = "live-override-group mb-2";
      const title = document.createElement("code");
      title.className = "block mb-0.5 text-primary font-mono text-xs truncate";
      title.textContent = selector;
      group.appendChild(title);
      for (const override of list) {
        const chip = document.createElement("div");
        chip.className =
          "live-override flex items-center justify-between gap-1.5 py-px px-0 font-mono text-xs text-base-content [&_span]:overflow-hidden [&_span]:text-ellipsis [&_span]:whitespace-nowrap";
        const declaration = document.createElement("span");
        declaration.textContent = `${override.prop}: ${override.value}`;
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className =
          "live-clear bg-transparent text-muted cursor-pointer text-base leading-none py-0.5 px-1 rounded-sm hover:text-error hover:bg-base-200";
        remove.textContent = "×";
        remove.title = m.live_change_remove();
        remove.addEventListener("click", () => changes.clear(override.prop, override.selector));
        chip.append(declaration, remove);
        group.appendChild(chip);
      }
      elements.overrides.appendChild(group);
    }
  };

  const styleRow = (prop: string, label: string, kind: string | undefined, computed: string): HTMLElement => {
    const override = overriddenFor(prop);
    const row = document.createElement("div");
    row.className =
      "grid grid-cols-[82px_minmax(0,1fr)_auto_auto] items-center gap-1.25 py-px px-0 [&_label]:text-xs [&_label]:text-muted [&_label]:overflow-hidden [&_label]:text-ellipsis [&_label]:whitespace-nowrap [&_input[type=text]]:font-mono [&_input[type=color]]:size-5 [&_input[type=color]]:p-0 [&_input[type=color]]:border [&_input[type=color]]:border-base-300 [&_input[type=color]]:rounded-sm [&_input[type=color]]:bg-transparent";
    row.dataset.prop = prop;
    const name = document.createElement("label");
    name.textContent = label;
    const input = document.createElement("input");
    input.className = "input input-xs";
    input.type = "text";
    input.spellcheck = false;
    input.value = override?.value ?? "";
    input.placeholder = computed || "auto";
    input.addEventListener("input", () => changes.apply(prop, input.value));
    row.append(name, input);
    if (kind === "color") {
      const swatch = document.createElement("input");
      swatch.type = "color";
      swatch.value = toHexColor(override?.value ?? computed) ?? "#000000";
      swatch.addEventListener("input", () => {
        input.value = swatch.value;
        changes.apply(prop, swatch.value);
      });
      row.appendChild(swatch);
    }
    const clear = document.createElement("button");
    clear.type = "button";
    clear.className = "live-clear bg-transparent text-muted cursor-pointer text-base leading-none py-0.5 px-1 rounded-sm hover:text-error hover:bg-base-200";
    clear.textContent = "×";
    clear.title = m.live_style_clear({ property: prop });
    clear.classList.toggle("hidden", !override);
    clear.addEventListener("click", () => changes.clear(prop, selection?.info.selector));
    row.appendChild(clear);
    return row;
  };

  const renderSelection = (): void => {
    elements.controls.replaceChildren();
    rows.clear();
    if (!selection) {
      elements.selection.textContent = m.live_selection_hint();
      return;
    }
    const { info, styles } = selection;
    elements.selection.replaceChildren();
    const head = document.createElement("div");
    head.className =
      "flex items-baseline justify-between gap-2 text-base-content font-mono text-sm [&_strong]:font-semibold [&_strong]:overflow-hidden [&_strong]:text-ellipsis [&_strong]:whitespace-nowrap";
    const tag = document.createElement("strong");
    tag.textContent = `<${info.tag}${info.id ? `#${info.id}` : ""}${info.classes.map((name) => `.${name}`).join("")}>`;
    const meta = document.createElement("span");
    meta.className = "flex-none text-muted text-xs";
    meta.textContent = `${Math.round(info.rect.w)} × ${Math.round(info.rect.h)}`;
    head.append(tag, meta);
    const path = document.createElement("code");
    path.className = "block mt-0.5 text-primary font-mono text-xs truncate";
    path.textContent = info.selector;
    path.title = info.text;
    elements.selection.append(head, path);

    for (const group of LIVE_STYLE_GROUPS) {
      const title = document.createElement("div");
      title.className = "mt-2.5 mb-1 mx-0 text-base-content text-sm font-semibold";
      title.textContent = group.title;
      elements.controls.appendChild(title);
      for (const prop of group.props) {
        const row = styleRow(prop.prop, prop.label, prop.kind, styles[prop.prop] ?? "");
        rows.set(prop.prop, row);
        elements.controls.appendChild(row);
      }
    }

    const custom = document.createElement("form");
    custom.className = "[&_input]:font-mono grid grid-cols-[1fr_1fr_auto] gap-1.25 mt-3";
    const propInput = document.createElement("input");
    propInput.className = "input input-xs";
    propInput.type = "text";
    propInput.placeholder = m.live_property();
    propInput.spellcheck = false;
    propInput.setAttribute("aria-label", m.live_property_label());
    const valueInput = document.createElement("input");
    valueInput.className = "input input-xs";
    valueInput.type = "text";
    valueInput.placeholder = m.live_value();
    valueInput.spellcheck = false;
    valueInput.setAttribute("aria-label", m.live_value_label());
    const add = document.createElement("button");
    add.type = "submit";
    add.className = "btn btn-outline btn-xs";
    showGlyph(add, "check", m.live_style_set());
    custom.addEventListener("submit", (event) => {
      event.preventDefault();
      const prop = propInput.value.trim();
      if (!prop) return;
      changes.apply(prop, valueInput.value.trim());
      propInput.value = "";
      valueInput.value = "";
    });
    custom.append(propInput, valueInput, add);
    elements.controls.appendChild(custom);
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
