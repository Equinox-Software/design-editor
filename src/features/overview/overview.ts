// What the design uses: components, colors and forms.

import { m } from "../../paraglide/messages.js";
import type { Editor } from "../../core/editing/state.ts";
import { usageReport } from "../../exchange/diagrams/overview.ts";
import { el } from "../../ui/dom.ts";
import { fillGradually } from "../../ui/fill.ts";
import { stale, staleContent } from "../../ui/stale.ts";

function usageChip(label: string, title: string, onJump: () => void, property?: string): HTMLButtonElement {
  const chip = el("button", "usage-chip");
  chip.type = "button";
  chip.title = title;
  chip.textContent = label;
  if (property) {
    const prop = el("span", "usage-prop");
    prop.textContent = property;
    chip.appendChild(prop);
  }
  chip.addEventListener("click", onJump);
  return chip;
}

const PART_ROWS = 100;
const ROW_HEIGHT = 24;

/** Adds rows in parts the browser can skip while they are out of sight. */
function* addRows(list: HTMLElement, rows: ReadonlyArray<() => HTMLElement>): Generator<void> {
  for (let start = 0; start < rows.length; start += PART_ROWS) {
    const making = rows.slice(start, start + PART_ROWS);
    const part = list.appendChild(el("div", "usage-part"));
    part.style.setProperty("contain-intrinsic-block-size", `auto ${making.length * ROW_HEIGHT}px`);
    for (const make of making) {
      part.append(make());
      yield;
    }
  }
}

/** Where every color, component and element is used, as screen/module paths. */
export function renderOverview(editor: Editor, container: HTMLElement, onJump: (id: string) => void): void {
  if (!stale(container, String(editor.docRevision), editor)) return;
  const report = usageReport(editor.doc);
  if (!staleContent(container, JSON.stringify(report), editor)) return;

  const columns = el("div", "overview-columns");

  // Colors: screen heading, then the layers using it.
  const colors = el("section", "overview-section");
  const colorHead = el("div", "overview-head");
  colorHead.textContent = m.overview_colors();
  colors.appendChild(colorHead);
  const colorGroups = report.colors;
  if (colorGroups.length === 0) {
    const empty = el("div", "empty-note");
    empty.textContent = m.overview_no_colors();
    colors.appendChild(empty);
  }
  const fillColors = function* (): Generator<void> {
    for (const group of colorGroups) {
      const row = el("div", "overview-group");
      const head = el("div", "overview-group-head");
      const swatch = el("span", "overview-swatch");
      swatch.style.background = group.resolved;
      const label = el("span", "overview-label");
      label.textContent = group.value;
      head.append(swatch, label);
      if (group.value.startsWith("@")) head.append(el("span", "overview-meta", group.resolved));
      row.appendChild(head);

      const list = el("div", "usage-list");
      row.appendChild(list);
      colors.appendChild(row);
      const rows = group.usages.flatMap((usage, index) => {
        const rest = usage.path.slice(1);
        const labelText = rest.length > 0 ? rest.join(" › ") : m.overview_frame();
        const chip = (): HTMLElement => usageChip(labelText, usage.path.join(" / "), () => onJump(usage.nodeId), usage.property);
        return usage.screen === group.usages[index - 1]?.screen ? [chip] : [() => el("div", "usage-screen", usage.screen), chip];
      });
      yield* addRows(list, rows);
    }
  };
  columns.appendChild(colors);

  // Components: MUI controls and named module frames, with where each is used.
  const components = el("section", "overview-section");
  const componentHead = el("div", "overview-head");
  componentHead.textContent = m.tab_components();
  components.appendChild(componentHead);
  const componentGroups = report.components;
  if (componentGroups.length === 0) {
    const empty = el("div", "empty-note");
    empty.textContent = m.overview_no_components();
    components.appendChild(empty);
  }
  const fillComponents = function* (): Generator<void> {
    for (const group of componentGroups) {
      const row = el("div", "overview-group");
      const head = el("div", "overview-group-head");
      if (group.kind === "mui") {
        const badge = el("span", "overview-badge");
        badge.textContent = "MUI";
        head.appendChild(badge);
      } else {
        const marker = el("span", "layer-icon");
        marker.appendChild(el("span", "shape shape-frame"));
        head.appendChild(marker);
      }
      const label = el("span", "overview-label");
      label.textContent = group.name;
      head.append(label);
      row.appendChild(head);

      const list = el("div", "usage-list");
      row.appendChild(list);
      components.appendChild(row);
      const chips = group.usages.map((usage) => () => {
        const where = usage.path.slice(0, -1);
        return usageChip(where.length > 0 ? where.join(" › ") : m.overview_screen(), usage.path.join(" / "), () => onJump(usage.nodeId));
      });
      yield* addRows(list, chips);
    }
  };
  columns.appendChild(components);

  // Elements: text grouped by its glyph, shapes by their name.
  const elements = el("section", "overview-section");
  const elementHead = el("div", "overview-head");
  elementHead.textContent = m.overview_elements();
  elements.appendChild(elementHead);
  const elementGroups = report.elements;
  if (elementGroups.length === 0) {
    const empty = el("div", "empty-note");
    empty.textContent = m.overview_no_elements();
    elements.appendChild(empty);
  }
  const fillElements = function* (): Generator<void> {
    for (const group of elementGroups) {
      const row = el("div", "overview-group");
      const head = el("div", "overview-group-head");
      const icon = el("span", "layer-icon");
      const shape = el("span", `shape shape-${group.type}`);
      if (group.type === "text") shape.textContent = "T";
      if (group.type === "icon") shape.textContent = "✦";
      icon.appendChild(shape);
      const label = el("span", "overview-label");
      label.textContent = group.label || group.type;
      head.append(icon, label);
      row.appendChild(head);

      const list = el("div", "usage-list");
      row.appendChild(list);
      elements.appendChild(row);
      const chips = group.usages.map((usage) => () => {
        const parents = usage.path.slice(0, -1);
        return usageChip(parents.length > 0 ? parents.join(" › ") : m.tab_canvas(), usage.path.join(" / "), () => onJump(usage.nodeId));
      });
      yield* addRows(list, chips);
    }
  };
  columns.appendChild(elements);

  fillGradually(container, [fillColors(), fillComponents(), fillElements()]);
  container.replaceChildren(columns);
}
