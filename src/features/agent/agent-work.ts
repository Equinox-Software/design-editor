// What an instruction does to the design, without a T3 Code thread: the built-in agent carries it
// out, or it stays on the layers as a task. Knows nothing about the panel.

import { findNode } from "../../core/design/tree.ts";
import type { Editor } from "../../core/editing/state.ts";
import { diffDocuments } from "./agent-diff.ts";
import type { RecordAgentInput } from "./agent-history.ts";
import { runAgent } from "./agent.ts";
import { existingIds, type Suggestion } from "./suggestion.ts";

export interface Request {
  /** The instruction without its mentions of tags. */
  prompt: string;
  /** The instruction with the names of the layers it mentions. */
  named: string;
  /** The layers it is about. */
  ids: string[];
}

export type Outcome =
  | { kind: "suggested"; reply: string; suggestion: Suggestion }
  /** The design changed in ways that are not worth a choice. */
  | { kind: "changed"; reply: string }
  | { kind: "answered"; reply: string }
  /** Nothing the agent knows, so it is a task now. */
  | { kind: "saved" };

export interface AgentWork {
  carryOut(request: Request): Outcome;
  saveTask(request: Pick<Request, "named" | "ids">): void;
}

export function createAgentWork(editor: Editor, record: (entry: RecordAgentInput) => void): AgentWork {
  const saveTask: AgentWork["saveTask"] = ({ ids, named }) => {
    const before = structuredClone(editor.doc);
    let isChanged = false;
    editor.update((doc) => {
      for (const id of ids) {
        const node = findNode(doc.root, id);
        if (!node) continue;
        node.task = node.task ? `${node.task}\n${named}` : named;
        isChanged = true;
      }
    });
    if (isChanged) record({ title: named, kind: "task", before, after: structuredClone(editor.doc), changedIds: ids });
    editor.setTags([]);
  };

  const carryOut = ({ prompt, named, ids }: Request): Outcome => {
    const base = structuredClone(editor.doc);
    const { reply, doc: after, changedIds, isUnknown } = runAgent(prompt, editor.doc, ids);
    if (isUnknown && editor.tags.length > 0) {
      saveTask({ ids, named });
      return { kind: "saved" };
    }
    if (JSON.stringify(after) === JSON.stringify(base)) return { kind: "answered", reply };
    const title = named || prompt;
    const changes = diffDocuments(base, after);
    if (changes.length > 0) {
      editor.setTags([]);
      const selected = new Set(changes.map((change) => change.id));
      return { kind: "suggested", reply, suggestion: { prompt: title, changes, selected, base, after, changedIds, state: "open" } };
    }
    editor.update((doc) => Object.assign(doc, after));
    const left = existingIds(editor, changedIds);
    if (left.length > 0) editor.select(left);
    editor.setTags([]);
    record({ title, kind: "changes", before: base, after: structuredClone(editor.doc), changedIds: left });
    return { kind: "changed", reply };
  };

  return { carryOut, saveTask };
}
