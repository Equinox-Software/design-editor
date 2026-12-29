// How the selected layer takes its size in a stack.

import type { DesignNode, SizingMode } from "../../core/model.ts";
import type { Editor } from "../../core/state.ts";
import { el } from "../../ui/dom.ts";
import { labeledSelect, optionalNumberField, section } from "../../ui/fields.ts";
import { updateSelected } from "./selection.ts";

export function renderSizingInspector(editor: Editor, container: HTMLElement, node: DesignNode): void {
  const modes = [node.sizing?.x ?? "fixed", node.sizing?.y ?? "fixed"];
  const limits = [node.minW, node.maxW, node.minH, node.maxH].some((limit) => limit !== undefined);
  const isSet = node.sizing !== undefined || limits;
  const sizingSection = section(container, "Sizing and constraints", { open: isSet, hint: isSet ? modes.join(" × ") : "" });
  const setSizing = (axis: "x" | "y", value: SizingMode): void => {
    updateSelected(editor, (target) => {
      const sizing = { ...(target.sizing ?? {}) };
      if (value === "fixed") delete sizing[axis];
      else sizing[axis] = value;
      if ((sizing.x && sizing.x !== "fixed") || (sizing.y && sizing.y !== "fixed")) target.sizing = sizing;
      else delete target.sizing;
    });
  };
  const sizingRow = el("div", "insp-row");
  sizingRow.append(
    labeledSelect(
      "Width",
      [
        ["fixed", "Fixed"],
        ["fill", "Fill"],
        ["hug", "Hug"],
      ],
      node.sizing?.x ?? "fixed",
      (value) => setSizing("x", value as SizingMode),
    ),
    labeledSelect(
      "Height",
      [
        ["fixed", "Fixed"],
        ["fill", "Fill"],
        ["hug", "Hug"],
      ],
      node.sizing?.y ?? "fixed",
      (value) => setSizing("y", value as SizingMode),
    ),
  );
  sizingSection.appendChild(sizingRow);
  const setLimit = (key: "minW" | "maxW" | "minH" | "maxH", value: number | undefined): void => {
    updateSelected(editor, (target) => {
      if (value === undefined) delete target[key];
      else target[key] = Math.max(0, value);
    });
  };
  const widthLimits = el("div", "insp-row");
  widthLimits.append(
    optionalNumberField("Min W", node.minW, (value) => setLimit("minW", value)),
    optionalNumberField("Max W", node.maxW, (value) => setLimit("maxW", value)),
  );
  const heightLimits = el("div", "insp-row");
  heightLimits.append(
    optionalNumberField("Min H", node.minH, (value) => setLimit("minH", value)),
    optionalNumberField("Max H", node.maxH, (value) => setLimit("maxH", value)),
  );
  sizingSection.append(widthLimits, heightLimits);
}
