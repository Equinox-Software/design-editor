// What several selected layers have in common.

import { deleteSelection, groupSelection } from "../../canvas/actions.ts";
import { type DesignNode, findNode } from "../../core/model.ts";
import type { Editor } from "../../core/state.ts";
import { distributeLayers } from "../../core/structure.ts";
import { el } from "../../ui/dom.ts";
import { colorField, glyphAction, numberField, section, stepInput } from "../../ui/fields.ts";
import type { Glyph } from "../../ui/glyphs.ts";
import { align, updateSelected } from "./selection.ts";
import { trackingField } from "./tracking-field.ts";

/** What several selected layers can share, and how to arrange them. */
export function renderSelectionInspector(editor: Editor, container: HTMLElement, ids: string[]): void {
  const title = el("div", "insp-title");
  const name = el("span");
  name.textContent = `${ids.length} layers`;
  title.appendChild(name);
  container.appendChild(title);
  const selectedNodes = ids.map((id) => findNode(editor.doc.root, id)).filter((entry): entry is DesignNode => entry !== null);
  if (selectedNodes.length > 0) renderShared(editor, container, selectedNodes);
  renderArrange(editor, container, ids);
  section(container, "Requirements").appendChild(trackingField(editor, ids));
  const actions = el("div", "insp-actions");
  actions.append(
    glyphAction("group", "Group", "Group: wrap the layers in a frame (Ctrl/Cmd+G)", () => groupSelection(editor)),
    glyphAction("trash", "Delete", "Delete (Del)", () => deleteSelection(editor)),
  );
  container.appendChild(actions);
}

function renderShared(editor: Editor, container: HTMLElement, selectedNodes: DesignNode[]): void {
  const shared = section(container, "Shared");
  const first = selectedNodes[0];
  const appearance = el("div", "insp-row");
  appearance.append(
    colorField(editor, first.fill, (value) =>
      updateSelected(editor, (target) => {
        target.fill = value;
      }),
    ),
    numberField("R", first.radius, (value) =>
      updateSelected(editor, (target) => {
        target.radius = Math.max(0, value);
      }),
    ),
  );
  shared.appendChild(appearance);
  shared.appendChild(
    numberField("Opacity", first.opacity, (value) =>
      updateSelected(editor, (target) => {
        target.opacity = Math.min(1, Math.max(0, value));
      }),
    ),
  );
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
  const grid = el("div", "insp-row three");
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
    const spacing = el("div", "insp-row");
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
