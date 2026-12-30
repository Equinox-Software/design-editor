// How a frame places the layers in it.

import { clipsContent, type DesignNode, type StackAlign, type StackJustify } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import { el } from "../../ui/dom.ts";
import { checkboxField, inRange, labeledSelect, numberField } from "../../ui/fields.ts";
import { section } from "../../ui/section.ts";
import { segments } from "../../ui/segments.ts";
import { updateSelected } from "./selection.ts";
import { m } from "../../paraglide/messages.js";
import { findNode } from "../../core/design/tree.ts";

const distanceField = (label: string, value: number, onCommit: (value: number) => void): HTMLElement => inRange(numberField(label, value, onCommit), 0);

/** Whether a frame places its layers in a row or column, and how. */
export function renderLayoutInspector(editor: Editor, container: HTMLElement, node: DesignNode): void {
  const layoutSection = section(container, m.inspector_layout());
  const setDirection = (value: "none" | "row" | "column"): void =>
    editor.update((doc) => {
      const target = findNode(doc.root, node.id);
      if (!target) return;
      if (value === "none") {
        target.stack = null;
        return;
      }
      const previous = target.stack;
      target.stack = { ...previous, dir: value, gap: previous?.gap ?? 12, pad: previous?.pad ?? 16 };
      if (value === "column") delete target.stack.wrap;
    });
  layoutSection.append(
    segments(
      m.inspector_direction(),
      [
        { id: "none", label: m.inspector_direction_free() },
        { id: "row", label: m.inspector_direction_row() },
        { id: "column", label: m.inspector_direction_column() },
      ],
      node.stack?.dir ?? "none",
      setDirection,
    ).element,
  );
  if (node.stack) renderStack(editor, layoutSection, node.stack);
  layoutSection.appendChild(
    checkboxField(m.inspector_clip(), clipsContent(node), (value) =>
      updateSelected(editor, (target) => {
        if (value === (target.type === "frame")) delete target.clip;
        else target.clip = value;
      }),
    ),
  );
}

function renderStack(editor: Editor, layoutSection: HTMLElement, stack: NonNullable<DesignNode["stack"]>): void {
  const stackRow = el("div", "grid grid-cols-[1fr_1fr] gap-1.5");
  stackRow.append(
    distanceField(m.inspector_gap(), stack.gap, (value) =>
      updateSelected(editor, (target) => {
        if (target.stack) target.stack.gap = Math.max(0, value);
      }),
    ),
    distanceField(m.inspector_pad(), stack.pad, (value) =>
      updateSelected(editor, (target) => {
        if (target.stack) target.stack.pad = Math.max(0, value);
      }),
    ),
  );
  layoutSection.appendChild(stackRow);
  const settingPad = (side: "padTop" | "padRight" | "padBottom" | "padLeft", value: number): void =>
    updateSelected(editor, (target) => {
      if (!target.stack) return;
      const next = Math.max(0, value);
      if (next === target.stack.pad) delete target.stack[side];
      else target.stack[side] = next;
    });
  const padRow = el("div", "grid grid-cols-[1fr_1fr] gap-1.5");
  padRow.append(
    distanceField(m.inspector_pad_top(), stack.padTop ?? stack.pad, (value) => settingPad("padTop", value)),
    distanceField(m.inspector_pad_right(), stack.padRight ?? stack.pad, (value) => settingPad("padRight", value)),
  );
  const padRow2 = el("div", "grid grid-cols-[1fr_1fr] gap-1.5");
  padRow2.append(
    distanceField(m.inspector_pad_bottom(), stack.padBottom ?? stack.pad, (value) => settingPad("padBottom", value)),
    distanceField(m.inspector_pad_left(), stack.padLeft ?? stack.pad, (value) => settingPad("padLeft", value)),
  );
  layoutSection.append(padRow, padRow2);
  const alignmentRow = el("div", "grid grid-cols-[1fr_1fr] gap-1.5");
  alignmentRow.append(
    labeledSelect(
      m.inspector_align(),
      [
        ["start", m.inspector_place_start()],
        ["center", m.inspector_place_center()],
        ["end", m.inspector_place_end()],
        ["stretch", m.inspector_place_stretch()],
      ],
      stack.align ?? "start",
      (value) =>
        updateSelected(editor, (target) => {
          if (!target.stack) return;
          if (value === "start") delete target.stack.align;
          else target.stack.align = value as StackAlign;
        }),
    ),
    labeledSelect(
      m.inspector_justify(),
      [
        ["start", m.inspector_place_start()],
        ["center", m.inspector_place_center()],
        ["end", m.inspector_place_end()],
        ["between", m.inspector_place_between()],
      ],
      stack.justify ?? "start",
      (value) =>
        updateSelected(editor, (target) => {
          if (!target.stack) return;
          if (value === "start") delete target.stack.justify;
          else target.stack.justify = value as StackJustify;
        }),
    ),
  );
  layoutSection.appendChild(alignmentRow);
  if (stack.dir === "row") {
    layoutSection.appendChild(
      checkboxField(m.inspector_wrap(), stack.wrap === true, (value) =>
        updateSelected(editor, (target) => {
          if (!target.stack) return;
          if (value) target.stack.wrap = true;
          else delete target.stack.wrap;
        }),
      ),
    );
  }
}
