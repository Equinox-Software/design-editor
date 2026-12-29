// What the design uses: components, colors and forms.

import type { Editor } from "../../core/state.ts";
import { usageReport } from "../../exchange/overview.ts";
import { el } from "../../ui/dom.ts";
import { staleFor } from "../../ui/stale.ts";

interface JumpChipElement extends HTMLButtonElement {
  jumpId?: string;
}

const overviewHandlers = new WeakMap<HTMLElement, (id: string) => void>();
const overviewBound = new WeakSet<HTMLElement>();
const overviewContent = new WeakMap<HTMLElement, { editor: Editor; key: string }>();

function usageChip(label: string, title: string, nodeId: string, property?: string): HTMLButtonElement {
  const chip = el("button", "usage-chip") as JumpChipElement;
  chip.type = "button";
  chip.title = title;
  chip.textContent = label;
  chip.jumpId = nodeId;
  if (property) {
    const prop = el("span", "usage-prop");
    prop.textContent = property;
    chip.appendChild(prop);
  }
  return chip;
}

/** Where every color, component and element is used, as screen/module paths. */
export function renderOverview(editor: Editor, container: HTMLElement, summary: HTMLElement, onJump: (id: string) => void): void {
  overviewHandlers.set(container, onJump);
  if (!overviewBound.has(container)) {
    overviewBound.add(container);
    container.addEventListener("click", (event) => {
      const chip = (event.target as HTMLElement | null)?.closest<JumpChipElement>(".usage-chip");
      if (chip?.jumpId) overviewHandlers.get(container)?.(chip.jumpId);
    });
  }
  if (!staleFor(container, editor, String(editor.docRevision))) return;
  const report = usageReport(editor.doc);
  const contentKey = JSON.stringify(report);
  const previous = overviewContent.get(container);
  let elementCount = 0;
  for (const group of report.elements) elementCount += group.usages.length;
  summary.textContent = `${editor.doc.root.length} screens, ${report.colors.length} colors, ${report.components.length} components, ${elementCount} elements`;
  if (previous?.editor === editor && previous.key === contentKey) return;
  overviewContent.set(container, { editor, key: contentKey });
  container.replaceChildren();

  const columns = el("div", "overview-columns");

  // Colors: screen heading, then the layers using it.
  const colors = el("section", "overview-section");
  const colorHead = el("div", "overview-head");
  colorHead.textContent = "Colors";
  colors.appendChild(colorHead);
  const colorGroups = report.colors;
  if (colorGroups.length === 0) {
    const empty = el("div", "empty-note");
    empty.textContent = "No colors in use.";
    colors.appendChild(empty);
  }
  for (const group of colorGroups) {
    const row = el("div", "overview-group");
    const head = el("div", "overview-group-head");
    const swatch = el("span", "overview-swatch");
    swatch.style.background = group.resolved;
    const label = el("span", "overview-label");
    label.textContent = group.value;
    const meta = el("span", "overview-meta");
    meta.textContent = group.value.startsWith("@") ? group.resolved : `${group.usages.length} ${group.usages.length === 1 ? "use" : "uses"}`;
    head.append(swatch, label, meta);
    row.appendChild(head);

    const list = el("div", "usage-list");
    let lastScreen: string | null = null;
    for (const usage of group.usages) {
      if (usage.screen !== lastScreen) {
        lastScreen = usage.screen;
        const screen = el("div", "usage-screen");
        screen.textContent = usage.screen;
        list.appendChild(screen);
      }
      const rest = usage.path.slice(1);
      const labelText = rest.length > 0 ? rest.join(" › ") : "frame";
      list.appendChild(usageChip(labelText, usage.path.join(" / "), usage.nodeId, usage.property));
    }
    row.appendChild(list);
    colors.appendChild(row);
  }
  columns.appendChild(colors);

  // Components: MUI controls and named module frames, with where each is used.
  const components = el("section", "overview-section");
  const componentHead = el("div", "overview-head");
  componentHead.textContent = "Components";
  components.appendChild(componentHead);
  const componentGroups = report.components;
  if (componentGroups.length === 0) {
    const empty = el("div", "empty-note");
    empty.textContent = "No components yet - controls and nested frames show up here.";
    components.appendChild(empty);
  }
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
    const meta = el("span", "overview-meta");
    meta.textContent = `${group.usages.length} ${group.usages.length === 1 ? "use" : "uses"}`;
    head.append(label, meta);
    row.appendChild(head);

    const list = el("div", "usage-list");
    for (const usage of group.usages) {
      const where = usage.path.slice(0, -1);
      list.appendChild(usageChip(where.length > 0 ? where.join(" › ") : "screen", usage.path.join(" / "), usage.nodeId));
    }
    row.appendChild(list);
    components.appendChild(row);
  }
  columns.appendChild(components);

  // Elements: text grouped by its glyph, shapes by their name.
  const elements = el("section", "overview-section");
  const elementHead = el("div", "overview-head");
  elementHead.textContent = "Elements";
  elements.appendChild(elementHead);
  const elementGroups = report.elements;
  if (elementGroups.length === 0) {
    const empty = el("div", "empty-note");
    empty.textContent = "No elements yet.";
    elements.appendChild(empty);
  }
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
    const meta = el("span", "overview-meta");
    meta.textContent = `${group.usages.length} ${group.usages.length === 1 ? "use" : "uses"}`;
    head.append(icon, label, meta);
    row.appendChild(head);

    const list = el("div", "usage-list");
    for (const usage of group.usages) {
      const parents = usage.path.slice(0, -1);
      list.appendChild(usageChip(parents.length > 0 ? parents.join(" › ") : "Canvas", usage.path.join(" / "), usage.nodeId));
    }
    row.appendChild(list);
    elements.appendChild(row);
  }
  columns.appendChild(elements);

  container.appendChild(columns);
}
