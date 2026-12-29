// The selected text.

import { type DesignNode, resolveColor } from "../../core/model.ts";
import type { Editor } from "../../core/state.ts";
import { el } from "../../ui/dom.ts";
import { colorField, ghostButton, hexOr, inRange, numberField, section, segmented, selectField, stepInput, textField } from "../../ui/fields.ts";
import { updateSelected } from "./selection.ts";

/** Font, color and alignment of the selected text. */
export function renderTextInspector(editor: Editor, container: HTMLElement, node: DesignNode): void {
  const textSection = section(container, "Text");
  textSection.append(
    textField(
      "Font",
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
  const size = el("div", "insp-row");
  size.append(
    inRange(
      numberField("Size", node.fontSize, (value) =>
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
  const spacing = el("div", "insp-row");
  spacing.append(
    stepInput(
      inRange(
        numberField("Line height", node.lineHeight ?? 1.3, (value) =>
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
      numberField("Letter spacing", node.letterSpacing ?? 0, (value) =>
        updateSelected(editor, (target) => {
          if (value === 0) delete target.letterSpacing;
          else target.letterSpacing = value;
        }),
      ),
      "0.1",
    ),
  );
  const look = el("div", "insp-row");
  look.append(
    colorField(editor, node.textColor, (value) =>
      updateSelected(editor, (target) => {
        target.textColor = value;
      }),
    ),
    segmented(
      "Text alignment",
      [
        { value: "left", label: "Align left", icon: "text-left" },
        { value: "center", label: "Align center", icon: "text-center" },
        { value: "right", label: "Align right", icon: "text-right" },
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

const WEIGHTS: ReadonlyArray<[number, string]> = [
  [100, "Thin"],
  [200, "Extra light"],
  [300, "Light"],
  [400, "Regular"],
  [500, "Medium"],
  [600, "Semibold"],
  [700, "Bold"],
  [800, "Extra bold"],
  [900, "Black"],
];

/** The weights by name; one in between shows as its number. */
function weightField(weight: number, onChange: (weight: number) => void): HTMLElement {
  const named = WEIGHTS.map(([value, name]) => [String(value), name] as [string, string]);
  if (!WEIGHTS.some(([value]) => value === weight)) named.unshift([String(weight), String(weight)]);
  return selectField("Weight", named, String(weight), (value) => onChange(Number(value)));
}

function richTextButton(editor: Editor): HTMLElement {
  return ghostButton("Make rich text", "Style parts of this text differently", () =>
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
  const runsBox = el("div", "runs-editor");
  node.runs?.forEach((run, index) => {
    const row = el("div", "run-row");
    const textInput = el("input", "input input-xs");
    textInput.type = "text";
    textInput.value = run.text;
    textInput.setAttribute("aria-label", "Run text");
    textInput.addEventListener("change", () =>
      updateSelected(editor, (target) => {
        if (!target.runs?.[index]) return;
        target.runs[index].text = textInput.value;
        syncRunText(target);
      }),
    );
    const boldLabel = el("label", "run-bold");
    boldLabel.title = "Bold";
    const boldInput = document.createElement("input");
    boldInput.type = "checkbox";
    boldInput.checked = run.bold === true;
    boldInput.setAttribute("aria-label", "Bold run");
    boldInput.addEventListener("change", () =>
      updateSelected(editor, (target) => {
        const entry = target.runs?.[index];
        if (!entry) return;
        if (boldInput.checked) entry.bold = true;
        else delete entry.bold;
      }),
    );
    boldLabel.append(boldInput, document.createTextNode("B"));
    const runColor = document.createElement("input");
    runColor.type = "color";
    runColor.className = "run-color";
    runColor.value = hexOr(resolveColor(editor.doc, run.color ?? node.textColor), "#000000");
    runColor.title = "Run color";
    runColor.setAttribute("aria-label", "Run color");
    runColor.addEventListener("input", () =>
      updateSelected(editor, (target) => {
        if (target.runs?.[index]) target.runs[index].color = runColor.value;
      }),
    );
    const linkInput = el("input", "input input-xs");
    linkInput.type = "text";
    linkInput.placeholder = "Link";
    linkInput.value = run.link ?? "";
    linkInput.title = "Screen or URL the run links to";
    linkInput.setAttribute("aria-label", "Run link");
    linkInput.addEventListener("change", () =>
      updateSelected(editor, (target) => {
        const entry = target.runs?.[index];
        if (!entry) return;
        const link = linkInput.value.trim();
        if (link) entry.link = link;
        else delete entry.link;
      }),
    );
    const remove = ghostButton("×", "Remove run", () =>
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
  const runActions = el("div", "insp-row");
  runActions.append(
    ghostButton("Add run", "Add another run", () =>
      updateSelected(editor, (target) => {
        target.runs ??= [];
        target.runs.push({ text: "Text" });
        syncRunText(target);
      }),
    ),
    ghostButton("Clear rich text", "Go back to one plain text", () =>
      updateSelected(editor, (target) => {
        delete target.runs;
      }),
    ),
  );
  runsBox.appendChild(runActions);
  return runsBox;
}
