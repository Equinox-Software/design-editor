// The list of what the agent changed in this session, each entry to jump to and to undo.

import type { Editor } from "../../core/editing/state.ts";
import { m } from "../../paraglide/messages.js";
import { getLocale } from "../../paraglide/runtime.js";
import type { Toast } from "../../ui/alert.ts";
import { el } from "../../ui/dom.ts";
import { glyphButton } from "../../ui/glyphs.ts";
import { kindLabel } from "./agent-diff.ts";
import type { AgentHistory, AgentHistoryEntry } from "./agent-history.ts";
import { existingIds } from "./suggestion.ts";

const HEAD = "flex items-baseline justify-between gap-2 text-muted text-xs font-[650] tracking-[0.05em] uppercase mb-1";
const COUNT = "font-normal tracking-[0] normal-case";
const ROW = "agent-history-item flex items-start justify-between gap-2 py-1.25 px-1.5 border border-base-300 rounded-lg bg-base-200 [&.reverted]:opacity-62";
/** Changes an entry names before it only counts them. */
const NAMED = 3;

const clock = (time: number): string => new Date(time).toLocaleTimeString(getLocale(), { hour: "2-digit", minute: "2-digit" });

function summaryOf({ changes, kind }: AgentHistoryEntry): string {
  const names = changes.slice(0, NAMED).map((change) => `${kindLabel(change.kind)} ${change.name}`);
  if (changes.length > NAMED) names.push(`+${changes.length - NAMED}`);
  return names.join(" · ") || (kind === "task" ? m.agent_history_saved_task() : m.agent_history_changed());
}

function statusOf({ status, kind }: AgentHistoryEntry): string {
  if (status === "reverted") return m.agent_history_reverted();
  return kind === "task" ? m.agent_history_task_saved() : m.agent_history_applied();
}

function describe(entry: AgentHistoryEntry): HTMLElement {
  const words = el("div", "flex flex-col gap-px min-w-0");
  words.append(
    el("strong", "agent-history-title text-sm leading-[1.3] wrap-anywhere", entry.title),
    el("span", "agent-history-summary text-muted text-xs leading-[1.35] wrap-anywhere", summaryOf(entry)),
    el("small", "agent-history-meta text-muted text-xs", `${statusOf(entry)} · ${clock(entry.time)}`),
  );
  return words;
}

/** Returns what draws the list; it is only drawn again when an entry came or changed. */
export function createHistoryList(editor: Editor, history: AgentHistory, container: HTMLElement, host: { toast: Toast; jump(id: string): void }): () => void {
  let shown = "";

  const showLayers = (entry: AgentHistoryEntry): void => {
    const ids = existingIds(editor, entry.changedIds);
    if (ids.length === 0) return host.toast(m.agent_history_missing(), "warning");
    editor.select(ids);
    host.jump(ids[0]);
  };

  const undo = (entry: AgentHistoryEntry): void => {
    const result = history.revert(entry.id, editor.doc);
    if (!result || result.applied === 0) return host.toast(m.agent_history_no_fit(), "warning");
    editor.replaceDoc(result.doc, { label: m.agent_history_undid_label({ title: entry.title }) });
    const ids = existingIds(editor, entry.changedIds);
    if (ids.length > 0) editor.select(ids);
    render();
    host.toast(m.agent_history_undid({ title: entry.title }), "success");
  };

  const row = (entry: AgentHistoryEntry): HTMLElement => {
    const label = entry.changedIds.length === 1 ? m.agent_history_show_layer() : m.agent_history_show_layers();
    const show = glyphButton("btn btn-outline btn-xs", "layers", label, label, () => showLayers(entry));
    show.disabled = existingIds(editor, entry.changedIds).length === 0;
    const revert = glyphButton("btn btn-outline btn-xs", "undo", m.agent_history_undo(), m.agent_history_undo(), () => undo(entry));
    revert.disabled = entry.status === "reverted";
    const actions = el("div", "agent-history-actions flex flex-none gap-0.75");
    actions.append(show, revert);
    const node = el("div", `${ROW}${entry.status === "reverted" ? " reverted" : ""}`);
    node.dataset.entry = entry.id;
    node.append(describe(entry), actions);
    return node;
  };

  const render = (): void => {
    const entries = history.entries();
    const key = entries.map((entry) => `${entry.id}:${entry.status}`).join("|");
    if (key === shown) return;
    shown = key;
    container.classList.toggle("hidden", entries.length === 0);
    const head = el("div", HEAD);
    head.append(el("span", "", m.agent_task_history_heading()), el("small", COUNT, m.agent_history_session({ count: entries.length })));
    const list = el("div", "flex flex-col gap-1");
    list.append(...entries.map(row));
    container.replaceChildren(head, list);
  };

  return render;
}
