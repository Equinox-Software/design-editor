// How a frame places the layers in it.

import { clipsContent } from "../../core/layout.ts";
import { type DesignNode, findNode, type StackAlign, type StackJustify } from "../../core/model.ts";
import type { Editor } from "../../core/state.ts";
import { el } from "../../ui/dom.ts";
import { checkboxField, labeledSelect, numberField, section } from "../../ui/fields.ts";
import { updateSelected } from "./selection.ts";

/** Whether a frame places its layers in a row or column, and how. */
export function renderLayoutInspector(editor: Editor, container: HTMLElement, node: DesignNode): void {
  const layoutSection = section(container, "Layout");
  const seg = el("div", "seg");
  for (const [value, label] of [
    ["none", "Free"],
    ["row", "Row"],
    ["column", "Column"],
  ] as const) {
    const active = value === "none" ? !node.stack : node.stack?.dir === value;
    const button = el("button", active ? "active" : "");
    button.type = "button";
    button.textContent = label;
    button.addEventListener("click", () => {
      editor.update((doc) => {
        const target = findNode(doc.root, node.id);
        if (!target) return;
        if (value === "none") {
          target.stack = null;
          return;
        }
        const previous = target.stack;
        target.stack = {
          ...(previous ?? { gap: 12, pad: 16 }),
          dir: value,
          gap: previous?.gap ?? 12,
          pad: previous?.pad ?? 16,
          ...(value === "column" ? { wrap: undefined } : {}),
        };
        if (target.stack && value === "column") delete target.stack.wrap;
      });
    });
    seg.appendChild(button);
  }
  layoutSection.appendChild(seg);
  if (node.stack) renderStack(editor, layoutSection, node.stack);
  layoutSection.appendChild(
    checkboxField("Clip content", clipsContent(node), (value) =>
      updateSelected(editor, (target) => {
        if (value === (target.type === "frame")) delete target.clip;
        else target.clip = value;
      }),
    ),
  );
}

function renderStack(editor: Editor, layoutSection: HTMLElement, stack: NonNullable<DesignNode["stack"]>): void {
  const stackRow = el("div", "insp-row");
  stackRow.append(
    numberField("Gap", stack.gap, (value) =>
      updateSelected(editor, (target) => {
        if (target.stack) target.stack.gap = Math.max(0, value);
      }),
    ),
    numberField("Pad", stack.pad, (value) =>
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
  const padRow = el("div", "insp-row");
  padRow.append(
    numberField("Pad top", stack.padTop ?? stack.pad, (value) => settingPad("padTop", value)),
    numberField("Pad right", stack.padRight ?? stack.pad, (value) => settingPad("padRight", value)),
  );
  const padRow2 = el("div", "insp-row");
  padRow2.append(
    numberField("Pad bottom", stack.padBottom ?? stack.pad, (value) => settingPad("padBottom", value)),
    numberField("Pad left", stack.padLeft ?? stack.pad, (value) => settingPad("padLeft", value)),
  );
  layoutSection.append(padRow, padRow2);
  const alignmentRow = el("div", "insp-row");
  alignmentRow.append(
    labeledSelect(
      "Align",
      [
        ["start", "Start"],
        ["center", "Center"],
        ["end", "End"],
        ["stretch", "Stretch"],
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
      "Justify",
      [
        ["start", "Start"],
        ["center", "Center"],
        ["end", "End"],
        ["between", "Space between"],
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
      checkboxField("Wrap to the next line", stack.wrap === true, (value) =>
        updateSelected(editor, (target) => {
          if (!target.stack) return;
          if (value) target.stack.wrap = true;
          else delete target.stack.wrap;
        }),
      ),
    );
  }
}
