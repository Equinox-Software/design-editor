// Fill, corners and opacity, which every layer has.

import type { DesignNode } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import { m } from "../../paraglide/messages.js";
import { colorField } from "../../ui/color-field.ts";
import { el } from "../../ui/dom.ts";
import { fieldPair, inRange, numberField, opacityField } from "../../ui/fields.ts";
import { setsSelected } from "./selection.ts";

/** The fields show the values of `node` and change all selected layers. */
export function appearanceFields(editor: Editor, node: DesignNode): HTMLElement[] {
  const fill = colorField(
    editor,
    node.fill,
    setsSelected(editor, (target, value) => void (target.fill = value)),
  );
  fill.prepend(el("span", "", m.inspector_fill()));
  const radius = numberField(
    m.inspector_radius(),
    node.radius,
    setsSelected(editor, (target, value) => void (target.radius = Math.max(0, value))),
  );
  const opacity = opacityField(
    node.opacity,
    setsSelected(editor, (target, value) => void (target.opacity = value)),
  );
  return [fill, fieldPair(inRange(radius, 0), opacity)];
}
