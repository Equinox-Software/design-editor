// The selected text: its font, spacing, color and alignment.

import type { DesignNode } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import { m } from "../../paraglide/messages.js";
import { colorField } from "../../ui/color-field.ts";
import { fieldPair, ghostButton, inRange, numberField, selectField, stepInput, textField } from "../../ui/fields.ts";
import { section } from "../../ui/section.ts";
import { segments } from "../../ui/segments.ts";
import { setsSelected, updateSelected } from "./selection.ts";
import { runsEditor } from "./text-runs.ts";

const USUAL_LINE_HEIGHT = 1.3;

const WEIGHTS: ReadonlyArray<[number, () => string]> = [
  [100, m.inspector_weight_100],
  [200, m.inspector_weight_200],
  [300, m.inspector_weight_300],
  [400, m.inspector_weight_400],
  [500, m.inspector_weight_500],
  [600, m.inspector_weight_600],
  [700, m.inspector_weight_700],
  [800, m.inspector_weight_800],
  [900, m.inspector_weight_900],
];

const fontField = (editor: Editor, node: DesignNode): HTMLElement =>
  textField(
    m.inspector_font(),
    node.fontFamily ?? "",
    setsSelected(editor, (target, value) => {
      const family = value.trim();
      if (family) target.fontFamily = family;
      else delete target.fontFamily;
    }),
    "Inter, sans-serif",
  );

const sizeField = (editor: Editor, node: DesignNode): HTMLElement =>
  inRange(
    numberField(
      m.inspector_font_size(),
      node.fontSize,
      setsSelected(editor, (target, value) => void (target.fontSize = Math.max(1, value))),
    ),
    1,
  );

/** The weights by name; one in between shows as its number. */
function weightField(editor: Editor, { fontWeight }: DesignNode): HTMLElement {
  const named = WEIGHTS.map(([value, name]): [string, string] => [String(value), name()]);
  if (!WEIGHTS.some(([value]) => value === fontWeight)) named.unshift([String(fontWeight), String(fontWeight)]);
  return selectField(
    m.inspector_weight(),
    named,
    String(fontWeight),
    setsSelected(editor, (target, value) => void (target.fontWeight = Number(value))),
  );
}

const lineHeightField = (editor: Editor, node: DesignNode): HTMLElement =>
  stepInput(
    inRange(
      numberField(
        m.inspector_line_height(),
        node.lineHeight ?? USUAL_LINE_HEIGHT,
        setsSelected(editor, (target, value) => {
          if (!(value > 0)) return;
          if (value === USUAL_LINE_HEIGHT) delete target.lineHeight;
          else target.lineHeight = value;
        }),
      ),
      0.5,
    ),
    "0.1",
  );

const letterSpacingField = (editor: Editor, node: DesignNode): HTMLElement =>
  stepInput(
    numberField(
      m.inspector_letter_spacing(),
      node.letterSpacing ?? 0,
      setsSelected(editor, (target, value) => {
        if (value === 0) delete target.letterSpacing;
        else target.letterSpacing = value;
      }),
    ),
    "0.1",
  );

const alignField = (editor: Editor, node: DesignNode): HTMLElement =>
  segments(
    m.inspector_text_align(),
    [
      { id: "left", label: m.inspector_text_left(), icon: "text-left" },
      { id: "center", label: m.inspector_text_center(), icon: "text-center" },
      { id: "right", label: m.inspector_text_right(), icon: "text-right" },
    ],
    node.align,
    setsSelected(editor, (target, value) => void (target.align = value)),
  ).element;

const richTextButton = (editor: Editor): HTMLElement =>
  ghostButton(m.inspector_rich_text(), m.inspector_rich_text_title(), () => updateSelected(editor, (target) => void (target.runs = [{ text: target.text }])));

export function renderTextInspector(editor: Editor, container: HTMLElement, node: DesignNode): void {
  const color = colorField(
    editor,
    node.textColor,
    setsSelected(editor, (target, value) => void (target.textColor = value)),
  );
  section(container, m.inspector_text()).append(
    fontField(editor, node),
    fieldPair(sizeField(editor, node), weightField(editor, node)),
    fieldPair(lineHeightField(editor, node), letterSpacingField(editor, node)),
    fieldPair(color, alignField(editor, node)),
    node.runs?.length ? runsEditor(editor, node) : richTextButton(editor),
  );
}
