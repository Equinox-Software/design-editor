// The pieces of a text that are formatted differently.

import { DEFAULT_TEXT, type DesignNode } from "../../core/design/model.ts";
import { resolveColor } from "../../core/design/tokens.ts";
import type { Editor } from "../../core/editing/state.ts";
import { m } from "../../paraglide/messages.js";
import { hexOr } from "../../ui/colors.ts";
import { el } from "../../ui/dom.ts";
import { fieldPair, ghostButton } from "../../ui/fields.ts";
import { updateSelected } from "./selection.ts";

type Run = NonNullable<DesignNode["runs"]>[number];
type ChangeRun = (change: (run: Run, target: DesignNode) => void) => void;

const ROW = "run-row p-1.5 border border-base-300 rounded-lg bg-base-200 flex flex-wrap items-center gap-1 [&_input[type=text]]:flex-[1_1_110px]";

/** Keeps the plain text of a layer the same as its pieces. */
function syncText(target: DesignNode): void {
  if (target.runs?.length) target.text = target.runs.map((run) => run.text).join("");
}

function textInput(label: string, value: string, commit: (value: string) => void): HTMLInputElement {
  const input = el("input", "input input-xs");
  Object.assign(input, { type: "text", value });
  input.setAttribute("aria-label", label);
  input.addEventListener("change", () => commit(input.value));
  return input;
}

function boldInput(run: Run, change: ChangeRun): HTMLElement {
  const label = el("label", "inline-flex items-center gap-0.75 text-sm font-bold cursor-pointer");
  label.title = m.inspector_weight_700();
  const input = el("input");
  Object.assign(input, { type: "checkbox", checked: run.bold === true });
  input.setAttribute("aria-label", m.inspector_run_bold());
  input.addEventListener("change", () =>
    change((target) => {
      if (input.checked) target.bold = true;
      else delete target.bold;
    }),
  );
  label.append(input, m.inspector_run_bold_mark());
  return label;
}

function colorInput(color: string, change: ChangeRun): HTMLElement {
  const input = el("input", "run-color w-6 h-5.5 p-0 border border-base-300 rounded-sm bg-transparent");
  Object.assign(input, { type: "color", value: hexOr(color, "#000000"), title: m.inspector_run_color() });
  input.setAttribute("aria-label", m.inspector_run_color());
  input.addEventListener("input", () => change((target) => void (target.color = input.value)));
  return input;
}

function linkInput(run: Run, change: ChangeRun): HTMLElement {
  const input = textInput(m.inspector_run_link(), run.link ?? "", (value) =>
    change((target) => {
      const link = value.trim();
      if (link) target.link = link;
      else delete target.link;
    }),
  );
  return Object.assign(input, { placeholder: m.inspector_link(), title: m.inspector_run_link_title() });
}

function removeRun(target: DesignNode, index: number): void {
  target.runs?.splice(index, 1);
  if (target.runs?.length) return syncText(target);
  target.text = "";
  delete target.runs;
}

function runRow(editor: Editor, node: DesignNode, run: Run, index: number): HTMLElement {
  const change: ChangeRun = (apply) =>
    updateSelected(editor, (target) => {
      const entry = target.runs?.[index];
      if (entry) apply(entry, target);
    });
  const row = el("div", ROW);
  row.append(
    textInput(m.inspector_run_text(), run.text, (text) =>
      change((entry, target) => {
        entry.text = text;
        syncText(target);
      }),
    ),
    boldInput(run, change),
    colorInput(resolveColor(editor.doc, run.color ?? node.textColor), change),
    linkInput(run, change),
    ghostButton("×", m.inspector_run_remove(), () => change((_, target) => removeRun(target, index))),
  );
  return row;
}

export function runsEditor(editor: Editor, node: DesignNode): HTMLElement {
  const add = (target: DesignNode): void => {
    (target.runs ??= []).push({ text: DEFAULT_TEXT });
    syncText(target);
  };
  const box = el("div", "flex flex-col gap-1.25 mt-1.5");
  box.append(
    ...(node.runs ?? []).map((run, index) => runRow(editor, node, run, index)),
    fieldPair(
      ghostButton(m.inspector_run_add(), m.inspector_run_add_title(), () => updateSelected(editor, add)),
      ghostButton(m.inspector_plain_text(), m.inspector_plain_text_title(), () => updateSelected(editor, (target) => void delete target.runs)),
    ),
  );
  return box;
}
