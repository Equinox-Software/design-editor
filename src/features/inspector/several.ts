// What several selected layers have in common, and how to arrange them.

import { findNode } from "../../core/design/tree.ts";
import { deleteSelection, groupSelection } from "../../canvas/editing/actions.ts";
import type { DesignNode } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import { distributeLayers } from "../../core/editing/structure.ts";
import { m } from "../../paraglide/messages.js";
import { CARD_NAME, CARD_TITLE } from "../../ui/classes.ts";
import { colorField } from "../../ui/color-field.ts";
import { el } from "../../ui/dom.ts";
import { fieldPair, numberField, stepInput } from "../../ui/fields.ts";
import { glyph, type Glyph, glyphButton } from "../../ui/glyphs.ts";
import { section } from "../../ui/section.ts";
import { appearanceFields } from "./appearance.ts";
import { align, type AlignMode, setsSelected } from "./selection.ts";
import { trackingField } from "./tracking-field.ts";

const ACTION = "btn btn-outline btn-sm";

const ALIGNMENTS: ReadonlyArray<[mode: AlignMode, icon: Glyph, label: () => string]> = [
  ["left", "align-left", m.align_left],
  ["hcenter", "center-x", m.align_hcenter],
  ["right", "align-right", m.align_right],
  ["top", "align-top", m.align_top],
  ["vcenter", "center-y", m.align_vcenter],
  ["bottom", "align-bottom", m.align_bottom],
];
const SPACINGS = [
  ["x", m.inspector_space_x, m.inspector_space_x_title],
  ["y", m.inspector_space_y, m.inspector_space_y_title],
] as const;

function cardTitle(editor: Editor, count: number): HTMLElement {
  const title = el("div", CARD_TITLE);
  title.append(
    glyph("layers"),
    el("span", CARD_NAME, m.inspector_layers_count({ count })),
    glyphButton("btn btn-ghost btn-xs", "group", m.inspector_group(), m.inspector_group_title(), () => groupSelection(editor)),
    glyphButton("btn btn-ghost btn-xs", "trash", m.inspector_delete(), m.inspector_delete_title(), () => deleteSelection(editor)),
  );
  return title;
}

/** Fields that only change the texts among the layers. */
function textFields(editor: Editor, first: DesignNode): HTMLElement[] {
  const changes = <T>(change: (node: DesignNode, value: T) => void) =>
    setsSelected<T>(editor, (node, value) => {
      if (node.type === "text") change(node, value);
    });
  const lineHeight = numberField(
    m.inspector_line_height(),
    first.lineHeight ?? 1.3,
    changes((node, value) => {
      if (value > 0) node.lineHeight = value;
    }),
  );
  return [
    fieldPair(
      numberField(
        m.inspector_font_size(),
        first.fontSize,
        changes((node, value) => void (node.fontSize = Math.max(1, value))),
      ),
      numberField(
        m.inspector_weight(),
        first.fontWeight,
        changes((node, value) => void (node.fontWeight = Math.min(900, Math.max(100, value)))),
      ),
    ),
    fieldPair(
      stepInput(lineHeight, "0.1"),
      numberField(
        m.inspector_spacing(),
        first.letterSpacing ?? 0,
        changes((node, value) => void (node.letterSpacing = value)),
      ),
    ),
    fieldPair(
      colorField(
        editor,
        first.textColor,
        changes((node, value) => void (node.textColor = value)),
      ),
    ),
  ];
}

function arrangeButtons(editor: Editor, ids: string[]): HTMLElement[] {
  const alignment = el("div", "flex gap-1");
  alignment.append(...ALIGNMENTS.map(([mode, icon, label]) => glyphButton(ACTION, icon, label(), label(), () => align(editor, mode))));
  if (ids.length < 3) return [alignment];
  const spacing = el("div", "flex gap-1");
  spacing.append(
    ...SPACINGS.map(([axis, label, title]) =>
      glyphButton(ACTION, `space-${axis}`, label(), title(), () => editor.update((doc) => distributeLayers(doc, ids, axis))),
    ),
  );
  return [alignment, spacing];
}

export function renderSelectionInspector(editor: Editor, container: HTMLElement, ids: string[]): void {
  container.appendChild(cardTitle(editor, ids.length));
  const nodes = ids.flatMap((id) => findNode(editor.doc.root, id) ?? []);
  if (nodes.length > 0) {
    const text = nodes.find((node) => node.type === "text");
    section(container, m.inspector_shared()).append(...appearanceFields(editor, nodes[0]), ...(text ? textFields(editor, text) : []));
  }
  section(container, m.inspector_align()).append(...arrangeButtons(editor, ids));
  section(container, m.inspector_requirements(), { open: false }).appendChild(trackingField(editor, ids));
}
