// Changes the agent suggests. Nothing touches the design until they are applied.

import { findNode } from "../../core/design/tree.ts";
import type { DesignDoc } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import { m } from "../../paraglide/messages.js";
import { type AgentChange, applyAgentChanges } from "./agent-diff.ts";

export interface Suggestion {
  /** The instruction that led to the changes. */
  prompt: string;
  changes: AgentChange[];
  /** The changes that are accepted. */
  selected: Set<string>;
  base: DesignDoc;
  after: DesignDoc;
  changedIds: string[];
  state: "open" | "applied" | "discarded";
}

export interface AppliedChange {
  prompt: string;
  before: DesignDoc;
  after: DesignDoc;
  changedIds: string[];
}

interface Outcome {
  applied: number;
  skipped: number;
  change: AppliedChange | null;
}

export const existingIds = (editor: Editor, ids: readonly string[]): string[] => ids.filter((id) => findNode(editor.doc.root, id));

/** The layers of the accepted changes, else all the agent worked on. */
function layersOf(editor: Editor, { changes, selected, changedIds }: Suggestion): string[] {
  const accepted = existingIds(
    editor,
    changes.filter(({ id }) => selected.has(id)).flatMap(({ nodeIds }) => nodeIds),
  );
  return accepted.length > 0 ? [...new Set(accepted)] : existingIds(editor, changedIds);
}

/** Applies the accepted changes, as far as they still fit, and selects their layers. */
export function applySuggestion(editor: Editor, suggestion: Suggestion): Outcome {
  const before = structuredClone(editor.doc);
  const { doc, applied, skipped } = applyAgentChanges(suggestion.base, suggestion.after, suggestion.selected, editor.doc);
  if (applied === 0) return { applied, skipped: skipped.length, change: null };
  editor.replaceDoc(doc, { label: applied === 1 ? m.agent_preview_applied_one() : m.agent_preview_applied_many({ count: applied }) });
  const changedIds = layersOf(editor, suggestion);
  if (changedIds.length > 0) editor.select(changedIds);
  suggestion.state = "applied";
  return { applied, skipped: skipped.length, change: { prompt: suggestion.prompt, before, after: structuredClone(editor.doc), changedIds } };
}
