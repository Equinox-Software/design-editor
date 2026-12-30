// How the selected layer takes its size in a stack.

import type { DesignNode, SizingMode } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import { el } from "../../ui/dom.ts";
import { labeledSelect, optionalNumberField } from "../../ui/fields.ts";
import { section } from "../../ui/section.ts";
import { updateSelected } from "./selection.ts";
import { m } from "../../paraglide/messages.js";

const MODES: Record<SizingMode, () => string> = {
  fixed: m.inspector_sizing_fixed,
  fill: m.inspector_sizing_fill,
  hug: m.inspector_sizing_hug,
};

const HINTS: Record<SizingMode, () => string> = {
  fixed: m.inspector_sizing_hint_fixed,
  fill: m.inspector_sizing_hint_fill,
  hug: m.inspector_sizing_hint_hug,
};

export function renderSizingInspector(editor: Editor, container: HTMLElement, node: DesignNode): void {
  const modes = [node.sizing?.x ?? "fixed", node.sizing?.y ?? "fixed"];
  const limits = [node.minW, node.maxW, node.minH, node.maxH].some((limit) => limit !== undefined);
  const isSet = node.sizing !== undefined || limits;
  const sizingSection = section(container, m.inspector_sizing(), { open: isSet, hint: isSet ? modes.map((mode) => HINTS[mode]()).join(" × ") : "" });
  const setSizing = (axis: "x" | "y", value: SizingMode): void => {
    updateSelected(editor, (target) => {
      const sizing = { ...(target.sizing ?? {}) };
      if (value === "fixed") delete sizing[axis];
      else sizing[axis] = value;
      if ((sizing.x && sizing.x !== "fixed") || (sizing.y && sizing.y !== "fixed")) target.sizing = sizing;
      else delete target.sizing;
    });
  };
  const options = Object.entries(MODES).map(([mode, label]): [string, string] => [mode, label()]);
  const sizingRow = el("div", "grid grid-cols-[1fr_1fr] gap-1.5");
  sizingRow.append(
    labeledSelect(m.inspector_width(), options, node.sizing?.x ?? "fixed", (value) => setSizing("x", value as SizingMode)),
    labeledSelect(m.inspector_height(), options, node.sizing?.y ?? "fixed", (value) => setSizing("y", value as SizingMode)),
  );
  sizingSection.appendChild(sizingRow);
  const setLimit = (key: "minW" | "maxW" | "minH" | "maxH", value: number | undefined): void => {
    updateSelected(editor, (target) => {
      if (value === undefined) delete target[key];
      else target[key] = Math.max(0, value);
    });
  };
  const widthLimits = el("div", "grid grid-cols-[1fr_1fr] gap-1.5");
  widthLimits.append(
    optionalNumberField(m.inspector_min_w(), node.minW, (value) => setLimit("minW", value)),
    optionalNumberField(m.inspector_max_w(), node.maxW, (value) => setLimit("maxW", value)),
  );
  const heightLimits = el("div", "grid grid-cols-[1fr_1fr] gap-1.5");
  heightLimits.append(
    optionalNumberField(m.inspector_min_h(), node.minH, (value) => setLimit("minH", value)),
    optionalNumberField(m.inspector_max_h(), node.maxH, (value) => setLimit("maxH", value)),
  );
  sizingSection.append(widthLimits, heightLimits);
}
