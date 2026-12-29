// The selected text.

import { type DesignNode, resolveColor } from "../../core/model.ts";
import type { Editor } from "../../core/state.ts";
import { el } from "../../ui/dom.ts";
import { colorField, ghostButton, hexOr, numberField, section, stepInput, textField } from "../../ui/fields.ts";
import { updateSelected } from "./selection.ts";

/** Font, color and alignment of the selected text. */
export function renderTextInspector(editor: Editor, container: HTMLElement, node: DesignNode): void {
  const textSection = section(container, "Text");
  const textRow = el("div", "insp-row");
  textRow.append(
    numberField("Size", node.fontSize, (value) =>
      updateSelected(editor, (target) => {
        target.fontSize = Math.max(1, value);
      }),
    ),
    numberField("Weight", node.fontWeight, (value) =>
      updateSelected(editor, (target) => {
        target.fontWeight = Math.min(900, Math.max(100, value));
      }),
    ),
  );
  textSection.appendChild(textRow);
  const colorRow = el("div", "insp-row");
  colorRow.appendChild(
    colorField(editor, node.textColor, (value) =>
      updateSelected(editor, (target) => {
        target.textColor = value;
      }),
    ),
  );
  textSection.appendChild(colorRow);
  const alignSeg = el("div", "seg");
  for (const option of ["left", "center", "right"] as const) {
    const button = el("button", option === node.align ? "active" : "");
    button.type = "button";
    button.textContent = option;
    button.addEventListener("click", () =>
      updateSelected(editor, (target) => {
        target.align = option;
      }),
    );
    alignSeg.appendChild(button);
  }
  textSection.appendChild(alignSeg);
  textSection.appendChild(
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
  const typographyRow = el("div", "insp-row");
  typographyRow.append(
    stepInput(
      numberField("Line height", node.lineHeight ?? 1.3, (value) =>
        updateSelected(editor, (target) => {
          if (!(value > 0)) return;
          if (value === 1.3) delete target.lineHeight;
          else target.lineHeight = value;
        }),
      ),
      "0.1",
    ),
    numberField("Letter spacing", node.letterSpacing ?? 0, (value) =>
      updateSelected(editor, (target) => {
        if (value === 0) delete target.letterSpacing;
        else target.letterSpacing = value;
      }),
    ),
  );
  textSection.appendChild(typographyRow);
  textSection.appendChild(node.runs?.length ? runsEditor(editor, node) : richTextButton(editor));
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
    const textInput = document.createElement("input");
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
    const linkInput = document.createElement("input");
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
