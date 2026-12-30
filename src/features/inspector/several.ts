// What several selected layers have in common.

import { deleteSelection, groupSelection } from "../../canvas/editing/actions.ts";
import type { DesignNode } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import { distributeLayers } from "../../core/editing/structure.ts";
import { CARD_NAME, CARD_TITLE } from "../../ui/classes.ts";
import { el } from "../../ui/dom.ts";
import { colorField, glyphAction, inRange, numberField, opacityField, section, stepInput } from "../../ui/fields.ts";
import { glyph, type Glyph, glyphButton } from "../../ui/glyphs.ts";
import { align, updateSelected } from "./selection.ts";
import { trackingField } from "./tracking-field.ts";
import { m } from "../../paraglide/messages.js";
import { findNode } from "../../core/design/tree.ts";

/** What several selected layers can share, and how to arrange them. */
export function renderSelectionInspector(editor: Editor, container: HTMLElement, ids: string[]): void {
  const title = el("div", CARD_TITLE);
  const name = el("span", CARD_NAME);
  name.textContent = m.inspector_layers_count({ count: ids.length });
  title.append(
    glyph("layers"),
    name,
    glyphButton("btn btn-ghost btn-xs", "group", m.inspector_group(), m.inspector_group_title(), () => groupSelection(editor)),
    glyphButton("btn btn-ghost btn-xs", "trash", m.inspector_delete(), m.inspector_delete_title(), () => deleteSelection(editor)),
  );
  container.appendChild(title);
  const selectedNodes = ids.map((id) => findNode(editor.doc.root, id)).filter((entry): entry is DesignNode => entry !== null);
  if (selectedNodes.length > 0) renderShared(editor, container, selectedNodes);
  renderArrange(editor, container, ids);
  section(container, m.inspector_requirements(), { open: false }).appendChild(trackingField(editor, ids));
}

function renderShared(editor: Editor, container: HTMLElement, selectedNodes: DesignNode[]): void {
  const shared = section(container, m.inspector_shared());
  const first = selectedNodes[0];
  const fill = colorField(editor, first.fill, (value) =>
    updateSelected(editor, (target) => {
      target.fill = value;
    }),
  );
  fill.prepend(el("span", "", m.inspector_fill()));
  const appearance = el("div", "grid grid-cols-[1fr_1fr] gap-1.5");
  appearance.append(
    inRange(
      numberField(m.inspector_radius(), first.radius, (value) =>
        updateSelected(editor, (target) => {
          target.radius = Math.max(0, value);
        }),
      ),
      0,
    ),
    opacityField(first.opacity, (value) =>
      updateSelected(editor, (target) => {
        target.opacity = value;
      }),
    ),
  );
  shared.append(fill, appearance);
  const texts = selectedNodes.filter((entry) => entry.type === "text");
  if (texts.length > 0) {
    const firstText = texts[0];
    const typography = el("div", "grid grid-cols-[1fr_1fr] gap-1.5");
    typography.append(
      numberField(m.inspector_font_size(), firstText.fontSize, (value) =>
        updateSelected(editor, (target) => {
          if (target.type === "text") target.fontSize = Math.max(1, value);
        }),
      ),
      numberField(m.inspector_weight(), firstText.fontWeight, (value) =>
        updateSelected(editor, (target) => {
          if (target.type === "text") target.fontWeight = Math.min(900, Math.max(100, value));
        }),
      ),
    );
    shared.appendChild(typography);
    const spacing = el("div", "grid grid-cols-[1fr_1fr] gap-1.5");
    spacing.append(
      stepInput(
        numberField(m.inspector_line_height(), firstText.lineHeight ?? 1.3, (value) =>
          updateSelected(editor, (target) => {
            if (target.type === "text" && value > 0) target.lineHeight = value;
          }),
        ),
        "0.1",
      ),
      numberField(m.inspector_spacing(), firstText.letterSpacing ?? 0, (value) =>
        updateSelected(editor, (target) => {
          if (target.type === "text") target.letterSpacing = value;
        }),
      ),
    );
    shared.appendChild(spacing);
    const textColorRow = el("div", "grid grid-cols-[1fr_1fr] gap-1.5");
    textColorRow.appendChild(
      colorField(editor, firstText.textColor, (value) =>
        updateSelected(editor, (target) => {
          if (target.type === "text") target.textColor = value;
        }),
      ),
    );
    shared.appendChild(textColorRow);
  }
}

function renderArrange(editor: Editor, container: HTMLElement, ids: string[]): void {
  const sectionAlign = section(container, m.inspector_align());
  const grid = el("div", "flex gap-1");
  const modes: Array<["left" | "hcenter" | "right" | "top" | "vcenter" | "bottom", Glyph, string]> = [
    ["left", "align-left", m.align_left()],
    ["hcenter", "center-x", m.align_hcenter()],
    ["right", "align-right", m.align_right()],
    ["top", "align-top", m.align_top()],
    ["vcenter", "center-y", m.align_vcenter()],
    ["bottom", "align-bottom", m.align_bottom()],
  ];
  for (const [mode, icon, label] of modes) {
    grid.appendChild(glyphAction(icon, label, label, () => align(editor, mode)));
  }
  sectionAlign.appendChild(grid);
  if (ids.length > 2) {
    const spacing = el("div", "flex gap-1");
    for (const [axis, label, title] of [
      ["x", m.inspector_space_x(), m.inspector_space_x_title()],
      ["y", m.inspector_space_y(), m.inspector_space_y_title()],
    ] as const) {
      spacing.appendChild(glyphAction(`space-${axis}`, label, title, () => editor.update((doc) => distributeLayers(doc, ids, axis))));
    }
    sectionAlign.appendChild(spacing);
  }
}
