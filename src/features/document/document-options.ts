// The options of the document: a preset to start from, and every part that can be left out.

import { m } from "../../paraglide/messages.js";
import { SETTINGS_LABEL, SETTINGS_ROW } from "../../ui/classes.ts";
import { el } from "../../ui/dom.ts";
import { segments, type Segment } from "../../ui/segments.ts";
import { DOCUMENT_PRESETS, type DocumentChoice, presetChoice, presetOf } from "./document-choice.ts";

type Part = "stories" | "flow" | "tasks" | "tokens";

const COMMENTS: ReadonlyArray<Segment<DocumentChoice["comments"]>> = [
  { id: "all", label: m.doc_all() },
  { id: "open", label: m.doc_comments_open() },
  { id: "none", label: m.doc_comments_none() },
];
const PARTS: ReadonlyArray<{ key: Part; label: string }> = [
  { key: "stories", label: m.doc_user_stories() },
  { key: "flow", label: m.doc_navigation() },
  { key: "tasks", label: m.doc_tasks() },
  { key: "tokens", label: m.doc_colors() },
];

export interface DocumentOptions {
  element: HTMLElement;
  /** What the dialog starts on. */
  first: HTMLElement;
}

function labelled(label: string, control: HTMLElement, className = ""): HTMLElement {
  const group = el("div", `flex flex-col gap-1 text-muted text-sm ${className}`);
  group.append(el("span", "", label), control);
  return group;
}

function partSwitch(label: string, change: (isOn: boolean) => void): { row: HTMLElement; input: HTMLInputElement } {
  const input = el("input", "toggle toggle-sm");
  input.type = "checkbox";
  input.setAttribute("role", "switch");
  input.addEventListener("change", () => change(input.checked));
  const row = el("label", SETTINGS_ROW);
  row.append(el("span", SETTINGS_LABEL, label), input);
  return { row, input };
}

/** Which screens the document is about, when some are selected. */
function screensChoice(count: number, change: (onlySelected: boolean) => void): HTMLElement {
  const options = [
    { id: "all", label: m.doc_all() },
    { id: "selected", label: m.doc_selected({ count }) },
  ];
  const buttons = segments(m.doc_screens(), options, "all", (id) => {
    buttons.show(id);
    change(id === "selected");
  });
  return labelled(m.doc_screens(), buttons.element);
}

/** The controls write into `choice` and call `changed`. */
export function documentOptions(
  choice: DocumentChoice,
  selected: number,
  changed: () => void,
  changeScreens: (onlySelected: boolean) => void,
): DocumentOptions {
  const change = (values: Partial<DocumentChoice>): void => {
    Object.assign(choice, values);
    show();
    changed();
  };
  const presets = segments(
    m.doc_preset_label(),
    DOCUMENT_PRESETS.map(({ id, label, hint }) => ({ id, label, title: hint })),
    null,
    (id) => change(presetChoice(id) ?? {}),
  );
  const comments = segments(m.doc_comments(), COMMENTS, null, (id) => change({ comments: id }));
  const parts = PARTS.map(({ key, label }) => ({ key, ...partSwitch(label, (isOn) => change({ [key]: isOn })) }));

  const show = (): void => {
    presets.show(presetOf(choice)?.id ?? null);
    comments.show(choice.comments);
    for (const { key, input } of parts) input.checked = choice[key];
  };
  show();

  const element = el("div", "flex flex-col gap-2.5 py-3.5 px-5 overflow-auto [&_.settings-row]:min-h-7 [&_.settings-row]:p-0 [&_.settings-row]:text-base");
  element.append(
    labelled(m.doc_preset(), presets.element, "[&_.seg]:grid [&_.seg]:grid-cols-[1fr_1fr]"),
    ...(selected > 0 ? [screensChoice(selected, changeScreens)] : []),
    labelled(m.doc_comments(), comments.element),
    ...parts.map(({ row }) => row),
  );
  return { element, first: presets.element.querySelector<HTMLElement>(".active") ?? presets.element.querySelector("button")! };
}
