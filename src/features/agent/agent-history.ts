// A short session history of what the agent changed, so a request can be
// inspected, jumped to and undone without digging through the global undo stack.

import type { DesignDoc } from "../../core/design/model.ts";
import { m } from "../../paraglide/messages.js";
import { applyAgentChanges, diffDocuments, type AgentChange } from "./agent-diff.ts";

export interface AgentHistoryEntry {
  id: string;
  time: number;
  title: string;
  kind: "changes" | "task";
  changes: AgentChange[];
  changedIds: string[];
  before: DesignDoc;
  after: DesignDoc;
  status: "applied" | "reverted";
}

export interface RecordAgentInput {
  title: string;
  kind: "changes" | "task";
  before: DesignDoc;
  after: DesignDoc;
  changedIds?: string[];
}

export interface RevertAgentResult {
  doc: DesignDoc;
  applied: number;
}

export interface AgentHistory {
  entries(): readonly AgentHistoryEntry[];
  record(input: RecordAgentInput): AgentHistoryEntry | null;
  /** Reverts the changes of one entry on top of the current document where they still fit. */
  revert(id: string, current: DesignDoc): RevertAgentResult | null;
  clear(): void;
}

const MAX_ENTRIES = 12;

export function createAgentHistory(maxEntries = MAX_ENTRIES): AgentHistory {
  const list: AgentHistoryEntry[] = [];
  let counter = 0;

  return {
    entries: () => list,
    record(input) {
      const changes = diffDocuments(input.before, input.after);
      if (input.kind === "changes" && changes.length === 0) return null;
      const title = input.title.trim() || (input.kind === "task" ? m.agent_saved_task_title() : m.agent_change());
      const entry: AgentHistoryEntry = {
        id: `ah${++counter}`,
        time: Date.now(),
        title,
        kind: input.kind,
        changes,
        changedIds: [...new Set(input.changedIds ?? [])],
        before: structuredClone(input.before),
        after: structuredClone(input.after),
        status: "applied",
      };
      list.unshift(entry);
      if (list.length > maxEntries) list.length = maxEntries;
      return entry;
    },
    revert(id, current) {
      const entry = list.find((item) => item.id === id);
      if (!entry || entry.status !== "applied") return null;
      const reversed = diffDocuments(entry.after, entry.before);
      const ids = reversed.map((change) => change.id);
      const result = applyAgentChanges(entry.after, entry.before, ids, current);
      if (result.applied === 0) return { doc: current, applied: 0 };
      entry.status = "reverted";
      return { doc: result.doc, applied: result.applied };
    },
    clear() {
      list.length = 0;
    },
  };
}
