// What several selected layers have in common.

import { deleteSelection, groupSelection } from "../../canvas/actions.ts";
import { type DesignNode, findNode } from "../../core/model.ts";
import type { Editor } from "../../core/state.ts";
import { distributeLayers } from "../../core/structure.ts";
import { el } from "../../ui/dom.ts";
import { colorField, glyphAction, inRange, numberField, opacityField, section, stepInput } from "../../ui/fields.ts";
import { glyph, type Glyph, glyphButton } from "../../ui/glyphs.ts";
import { align, updateSelected } from "./selection.ts";
import { trackingField } from "./tracking-field.ts";

/** What several selected layers can share, and how to arrange them. */
export function renderSelectionInspector(editor: Editor, container: HTMLElement, ids: string[]): void {
  const title = el("div", "insp-title");
  const name = el("span", "insp-name");
  name.textContent = `${ids.length} layers`;
  title.append(
    glyph("layers"),
    name,
    glyphButton("btn btn-ghost btn-xs", "group", "Group", "Group: wrap the layers in a frame (Ctrl/Cmd+G)", () => groupSelection(editor)),
    glyphButton("btn btn-ghost btn-xs", "trash", "Delete", "Delete (Del)", () => deleteSelection(editor)),
  );
  container.appendChild(title);
  const selectedNodes = ids.map((id) => findNode(editor.doc.root, id)).filter((entry): entry is DesignNode => entry !== null);
  if (selectedNodes.length > 0) renderShared(editor, container, selectedNodes);
  renderArrange(editor, container, ids);
  section(container, "Requirements", { open: false }).appendChild(trackingField(editor, ids));
}

function renderShared(editor: Editor, container: HTMLElement, selectedNodes: DesignNode[]): void {
  const shared = section(container, "Shared");
  const first = selectedNodes[0];
  const fill = colorField(editor, first.fill, (value) =>
    updateSelected(editor, (target) => {
      target.fill = value;
    }),
  );
  fill.prepend(el("span", "", "Fill"));
  const appearance = el("div", "insp-row");
  appearance.append(
    inRange(
      numberField("Radius", first.radius, (value) =>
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
    const typography = el("div", "insp-row");
    typography.append(
      numberField("Size", firstText.fontSize, (value) =>
        updateSelected(editor, (target) => {
          if (target.type === "text") target.fontSize = Math.max(1, value);
        }),
      ),
      numberField("Weight", firstText.fontWeight, (value) =>
        updateSelected(editor, (target) => {
          if (target.type === "text") target.fontWeight = Math.min(900, Math.max(100, value));
        }),
      ),
    );
    shared.appendChild(typography);
    const spacing = el("div", "insp-row");
    spacing.append(
      stepInput(
        numberField("Line height", firstText.lineHeight ?? 1.3, (value) =>
          updateSelected(editor, (target) => {
            if (target.type === "text" && value > 0) target.lineHeight = value;
          }),
        ),
        "0.1",
      ),
      numberField("Spacing", firstText.letterSpacing ?? 0, (value) =>
        updateSelected(editor, (target) => {
          if (target.type === "text") target.letterSpacing = value;
        }),
      ),
    );
    shared.appendChild(spacing);
    const textColorRow = el("div", "insp-row");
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
  const sectionAlign = section(container, "Align");
  const grid = el("div", "insp-tools");
  const modes: Array<["left" | "hcenter" | "right" | "top" | "vcenter" | "bottom", Glyph, string]> = [
    ["left", "align-left", "Align left"],
    ["hcenter", "center-x", "Center horizontally"],
    ["right", "align-right", "Align right"],
    ["top", "align-top", "Align top"],
    ["vcenter", "center-y", "Center vertically"],
    ["bottom", "align-bottom", "Align bottom"],
  ];
  for (const [mode, icon, label] of modes) {
    grid.appendChild(glyphAction(icon, label, label, () => align(editor, mode)));
  }
  sectionAlign.appendChild(grid);
  if (ids.length > 2) {
    const spacing = el("div", "insp-tools");
    for (const [axis, label] of [
      ["x", "Space evenly, horizontally"],
      ["y", "Space evenly, vertically"],
    ] as const) {
      spacing.appendChild(
        glyphAction(`space-${axis}`, label, `${label}: equal gaps between the outermost layers`, () =>
          editor.update((doc) => distributeLayers(doc, ids, axis)),
        ),
      );
    }
    sectionAlign.appendChild(spacing);
  }
}
