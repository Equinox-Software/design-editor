// What somebody wants in the document. The last choice is remembered.

import type { ReportOptions } from "../../exchange/documents/report.ts";
import { m } from "../../paraglide/messages.js";
import { readStored, writeStored } from "../../platform/stored-value.ts";

export type DocumentChoice = Omit<ReportOptions, "frames">;

const KEY = "slate.document";
const DEFAULT: DocumentChoice = { comments: "all", stories: true, flow: true, tasks: true, tokens: false };

export interface DocumentPreset {
  id: string;
  label: string;
  hint: string;
  options: DocumentChoice;
}

/** Starting points for the document export; every field stays editable afterwards. */
export const DOCUMENT_PRESETS: readonly DocumentPreset[] = [
  {
    id: "review",
    label: m.doc_preset_review(),
    hint: m.doc_preset_review_hint(),
    options: { comments: "all", stories: false, flow: false, tasks: true, tokens: false },
  },
  {
    id: "handoff",
    label: m.doc_preset_handoff(),
    hint: m.doc_preset_handoff_hint(),
    options: { comments: "open", stories: true, flow: true, tasks: true, tokens: true },
  },
  {
    id: "presentation",
    label: m.doc_preset_presentation(),
    hint: m.doc_preset_presentation_hint(),
    options: { comments: "none", stories: false, flow: false, tasks: false, tokens: false },
  },
  {
    id: "everything",
    label: m.doc_preset_everything(),
    hint: m.doc_preset_everything_hint(),
    options: { comments: "all", stories: true, flow: true, tasks: true, tokens: true },
  },
];

export function presetChoice(id: string): DocumentChoice | null {
  const preset = DOCUMENT_PRESETS.find((entry) => entry.id === id);
  return preset ? { ...preset.options } : null;
}

/** The preset with exactly these options. */
export const presetOf = (choice: DocumentChoice): DocumentPreset | undefined =>
  DOCUMENT_PRESETS.find(({ options }) => (Object.keys(DEFAULT) as Array<keyof DocumentChoice>).every((key) => options[key] === choice[key]));

export function readChoice(): DocumentChoice {
  const { comments, stories, flow, tasks, tokens } = (readStored(KEY, localStorage) ?? {}) as Partial<DocumentChoice>;
  return {
    comments: comments === "all" || comments === "open" || comments === "none" ? comments : DEFAULT.comments,
    stories: stories ?? DEFAULT.stories,
    flow: flow ?? DEFAULT.flow,
    tasks: tasks ?? DEFAULT.tasks,
    tokens: tokens ?? DEFAULT.tokens,
  };
}

export const rememberChoice = (choice: DocumentChoice): void => writeStored(KEY, choice, localStorage);
