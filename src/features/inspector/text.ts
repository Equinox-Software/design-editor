// The selected text.

import { DEFAULT_TEXT, type DesignNode } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import { el } from "../../ui/dom.ts";
import { colorField, ghostButton, hexOr, inRange, numberField, section, segmented, selectField, stepInput, textField } from "../../ui/fields.ts";
import { updateSelected } from "./selection.ts";
import { m } from "../../paraglide/messages.js";
import { resolveColor } from "../../core/design/tokens.ts";

/** Font, color and alignment of the selected text. */
export function renderTextInspector(editor: Editor, container: HTMLElement, node: DesignNode): void {
  const textSection = section(container, m.inspector_text());
  textSection.append(
    textField(
      m.inspector_font(),
      node.fontFamily ?? "",
      (value) =>
        updateSelected(editor, (target) => {
          const family = value.trim();
          if (family) target.fontFamily = family;
          else delete target.fontFamily;
        }),
      "Inter, sans-serif",
    ),
  );
  const size = el("div", "grid grid-cols-[1fr_1fr] gap-1.5");
  size.append(
    inRange(
      numberField(m.inspector_font_size(), node.fontSize, (value) =>
        updateSelected(editor, (target) => {
          target.fontSize = Math.max(1, value);
        }),
      ),
      1,
    ),
    weightField(node.fontWeight, (weight) =>
      updateSelected(editor, (target) => {
        target.fontWeight = weight;
      }),
    ),
  );
  const spacing = el("div", "grid grid-cols-[1fr_1fr] gap-1.5");
  spacing.append(
    stepInput(
      inRange(
        numberField(m.inspector_line_height(), node.lineHeight ?? 1.3, (value) =>
          updateSelected(editor, (target) => {
            if (!(value > 0)) return;
            if (value === 1.3) delete target.lineHeight;
            else target.lineHeight = value;
          }),
        ),
        0.5,
      ),
      "0.1",
    ),
    stepInput(
      numberField(m.inspector_letter_spacing(), node.letterSpacing ?? 0, (value) =>
        updateSelected(editor, (target) => {
          if (value === 0) delete target.letterSpacing;
          else target.letterSpacing = value;
        }),
      ),
      "0.1",
    ),
  );
  const look = el("div", "grid grid-cols-[1fr_1fr] gap-1.5");
  look.append(
    colorField(editor, node.textColor, (value) =>
      updateSelected(editor, (target) => {
        target.textColor = value;
      }),
    ),
    segmented(
      m.inspector_text_align(),
      [
        { value: "left", label: m.inspector_text_left(), icon: "text-left" },
        { value: "center", label: m.inspector_text_center(), icon: "text-center" },
        { value: "right", label: m.inspector_text_right(), icon: "text-right" },
      ],
      node.align,
      (value) =>
        updateSelected(editor, (target) => {
          target.align = value;
        }),
    ),
  );
  textSection.append(size, spacing, look);
  textSection.appendChild(node.runs?.length ? runsEditor(editor, node) : richTextButton(editor));
}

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

/** The weights by name; one in between shows as its number. */
function weightField(weight: number, onChange: (weight: number) => void): HTMLElement {
  const named = WEIGHTS.map(([value, name]) => [String(value), name()] as [string, string]);
  if (!WEIGHTS.some(([value]) => value === weight)) named.unshift([String(weight), String(weight)]);
  return selectField(m.inspector_weight(), named, String(weight), (value) => onChange(Number(value)));
}

function richTextButton(editor: Editor): HTMLElement {
  return ghostButton(m.inspector_rich_text(), m.inspector_rich_text_title(), () =>
    updateSelected(editor, (target) => {
      target.runs = [{ text: target.text }];
    }),
  );
}

function syncRunText(target: DesignNode): void {
  if (target.runs && target.runs.length > 0) target.text = target.runs.map((run) => run.text).join("");
}

/** The differently formatted pieces of a text. */
function runsEditor(editor: Editor, node: DesignNode): HTMLElement {
  const runsBox = el("div", "flex flex-col gap-1.25 mt-1.5");
  node.runs?.forEach((run, index) => {
    const row = el(
      "div",
      "run-row p-1.5 border border-base-300 rounded-lg bg-base-200 flex flex-wrap items-center gap-1 [&_input[type=text]]:flex-[1_1_110px]",
    );
    const textInput = el("input", "input input-xs");
    textInput.type = "text";
    textInput.value = run.text;
    textInput.setAttribute("aria-label", m.inspector_run_text());
    textInput.addEventListener("change", () =>
      updateSelected(editor, (target) => {
        if (!target.runs?.[index]) return;
        target.runs[index].text = textInput.value;
        syncRunText(target);
      }),
    );
    const boldLabel = el("label", "inline-flex items-center gap-0.75 text-sm font-bold cursor-pointer");
    boldLabel.title = m.inspector_weight_700();
    const boldInput = document.createElement("input");
    boldInput.type = "checkbox";
    boldInput.checked = run.bold === true;
    boldInput.setAttribute("aria-label", m.inspector_run_bold());
    boldInput.addEventListener("change", () =>
      updateSelected(editor, (target) => {
        const entry = target.runs?.[index];
        if (!entry) return;
        if (boldInput.checked) entry.bold = true;
        else delete entry.bold;
      }),
    );
    boldLabel.append(boldInput, m.inspector_run_bold_mark());
    const runColor = document.createElement("input");
    runColor.type = "color";
    runColor.className = "run-color w-6 h-5.5 p-0 border border-base-300 rounded-sm bg-transparent";
    runColor.value = hexOr(resolveColor(editor.doc, run.color ?? node.textColor), "#000000");
    runColor.title = m.inspector_run_color();
    runColor.setAttribute("aria-label", m.inspector_run_color());
    runColor.addEventListener("input", () =>
      updateSelected(editor, (target) => {
        if (target.runs?.[index]) target.runs[index].color = runColor.value;
      }),
    );
    const linkInput = el("input", "input input-xs");
    linkInput.type = "text";
    linkInput.placeholder = m.inspector_link();
    linkInput.value = run.link ?? "";
    linkInput.title = m.inspector_run_link_title();
    linkInput.setAttribute("aria-label", m.inspector_run_link());
    linkInput.addEventListener("change", () =>
      updateSelected(editor, (target) => {
        const entry = target.runs?.[index];
        if (!entry) return;
        const link = linkInput.value.trim();
        if (link) entry.link = link;
        else delete entry.link;
      }),
    );
    const remove = ghostButton("×", m.inspector_run_remove(), () =>
      updateSelected(editor, (target) => {
        if (!target.runs?.[index]) return;
        target.runs.splice(index, 1);
        if (target.runs.length === 0) {
          target.text = "";
          delete target.runs;
        } else syncRunText(target);
      }),
    );
    row.append(textInput, boldLabel, runColor, linkInput, remove);
    runsBox.appendChild(row);
  });
  const runActions = el("div", "grid grid-cols-[1fr_1fr] gap-1.5");
  runActions.append(
    ghostButton(m.inspector_run_add(), m.inspector_run_add_title(), () =>
      updateSelected(editor, (target) => {
        target.runs ??= [];
        target.runs.push({ text: DEFAULT_TEXT });
        syncRunText(target);
      }),
    ),
    ghostButton(m.inspector_plain_text(), m.inspector_plain_text_title(), () =>
      updateSelected(editor, (target) => {
        delete target.runs;
      }),
    ),
  );
  runsBox.appendChild(runActions);
  return runsBox;
}
