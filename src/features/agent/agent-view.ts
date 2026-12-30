// The agent panel: the layers tagged for the next instruction, the chat with
// the built-in agent or a coding agent in T3 Code, starter prompts, the tasks
// left on layers and a session history of what was changed.

import { m } from "../../paraglide/messages.js";
import { getLocale } from "../../paraglide/runtime.js";
import { button, el } from "../../ui/dom.ts";
import type { Editor } from "../../core/editing/state.ts";
import { findNode } from "../../core/design/model.ts";
import { describeLayers, resolveMentions } from "../../core/flow/agent-tags.ts";
import { runAgent, STARTER_PROMPTS } from "./agent.ts";
import { createAgentChat, type ChatMessage, type TagLabel } from "./agent-chat.ts";
import { diffDocuments, kindLabel } from "./agent-diff.ts";
import { createAgentHistory, type RecordAgentInput } from "./agent-history.ts";
import { createTaskList } from "./agent-tasks.ts";
import { createAgentThreads, type ThreadHost } from "./agent-threads.ts";
import { glyphButton } from "../../ui/glyphs.ts";

export interface AgentElements {
  panel: HTMLElement;
  toggle: HTMLButtonElement;
  /** Who gets the instruction. */
  target: HTMLSelectElement;
  close: HTMLButtonElement;
  tasks: HTMLElement;
  messages: HTMLElement;
  form: HTMLFormElement;
  tags: HTMLElement;
  input: HTMLTextAreaElement;
  hint: HTMLElement;
  pick: HTMLButtonElement;
  task: HTMLButtonElement;
  /** Optional hosts; when absent the panel creates them in place. */
  history?: HTMLElement;
  prompts?: HTMLElement;
}

export interface AgentHooks extends Omit<ThreadHost, "changed"> {
  copy(text: string, what: string): void;
  jump(id: string): void;
}

export interface AgentView {
  open(): void;
  isOpen(): boolean;
  /** Tags the selected layers and opens the panel; without a selection the next clicks tag. */
  tagSelection(): void;
  render(): void;
}

const clock = (time: number): string => new Date(time).toLocaleTimeString(getLocale(), { hour: "2-digit", minute: "2-digit" });

export function createAgentView(editor: Editor, elements: AgentElements, hooks: AgentHooks): AgentView {
  const { panel, toggle, input, form } = elements;
  /** What the panel was last drawn for. */
  let shown = "";

  const history = createAgentHistory();
  const historyHost = elements.history ?? el("section", "hidden flex-none max-h-31.5 overflow-auto py-1.5 px-2 border-t border-t-base-300");
  if (!elements.history) {
    historyHost.setAttribute("aria-label", m.agent_task_history());
    panel.insertBefore(historyHost, elements.form);
  }
  let historyShown = "";

  const renderHistory = (): void => {
    const entries = history.entries();
    historyHost.classList.toggle("hidden", entries.length === 0);
    if (entries.length === 0) {
      historyHost.replaceChildren();
      historyShown = "";
      return;
    }
    const key = entries.map((entry) => `${entry.id}:${entry.status}`).join("|");
    if (key === historyShown) return;
    historyShown = key;
    historyHost.replaceChildren();
    const head = el(
      "div",
      "flex items-baseline justify-between gap-2 text-muted text-xs font-[650] tracking-[0.05em] uppercase mb-1 [&_small]:font-normal [&_small]:tracking-[0] [&_small]:normal-case",
    );
    head.append(el("span", "", m.agent_task_history_heading()), el("small", "", m.agent_history_session({ count: entries.length })));
    const list = el("div", "flex flex-col gap-1");
    for (const entry of entries) {
      const row = el(
        "div",
        `flex items-start justify-between gap-2 py-1.25 px-1.5 border border-base-300 rounded-lg bg-base-200 [&.reverted]:opacity-62 agent-history-item${entry.status === "reverted" ? " reverted" : ""}`,
      );
      row.dataset.entry = entry.id;
      const copy = el("div", "flex flex-col gap-px min-w-0");
      const title = el("strong", "agent-history-title text-sm leading-[1.3] wrap-anywhere");
      title.textContent = entry.title;
      const summary = el("span", "agent-history-summary text-muted text-xs leading-[1.35] wrap-anywhere");
      const bits = entry.changes.slice(0, 3).map((change) => `${kindLabel(change.kind)} ${change.name}`);
      if (entry.changes.length > 3) bits.push(`+${entry.changes.length - 3}`);
      summary.textContent = bits.join(" · ") || (entry.kind === "task" ? m.agent_history_saved_task() : m.agent_history_changed());
      const meta = el("small", "agent-history-meta text-muted text-xs");
      meta.textContent = `${entry.status === "reverted" ? m.agent_history_reverted() : entry.kind === "task" ? m.agent_history_task_saved() : m.agent_history_applied()} · ${clock(entry.time)}`;
      copy.append(title, summary, meta);
      const actions = el("div", "agent-history-actions flex flex-none gap-0.75");
      const existing = () => entry.changedIds.filter((id) => findNode(editor.doc.root, id));
      const layersLabel = entry.changedIds.length === 1 ? m.agent_history_show_layer() : m.agent_history_show_layers();
      const showLayers = glyphButton("btn btn-outline btn-xs", "layers", layersLabel, layersLabel, () => {
        const survivors = existing();
        if (survivors.length === 0) {
          hooks.toast(m.agent_history_missing(), "warning");
          return;
        }
        editor.select(survivors);
        hooks.jump(survivors[0]);
      });
      showLayers.disabled = existing().length === 0;
      const undo = glyphButton("btn btn-outline btn-xs", "undo", m.agent_history_undo(), m.agent_history_undo(), () => {
        const result = history.revert(entry.id, editor.doc);
        if (!result || result.applied === 0) {
          hooks.toast(m.agent_history_no_fit(), "warning");
          return;
        }
        historyShown = "";
        editor.replaceDoc(result.doc, { label: m.agent_history_undid_label({ title: entry.title }) });
        const survivors = existing();
        if (survivors.length > 0) editor.select(survivors);
        renderHistory();
        hooks.toast(m.agent_history_undid({ title: entry.title }), "success");
      });
      undo.disabled = entry.status === "reverted";
      actions.append(showLayers, undo);
      row.append(copy, actions);
      list.appendChild(row);
    }
    historyHost.append(head, list);
  };

  const recordHistory = (entry: RecordAgentInput): void => {
    if (!history.record(entry)) return;
    historyShown = "";
    renderHistory();
  };

  const chat = createAgentChat(editor, elements.messages, {
    toast: hooks.toast,
    jump: hooks.jump,
    applied(info) {
      recordHistory({ title: info.prompt, kind: "changes", before: info.before, after: info.after, changedIds: info.changedIds });
    },
  });
  const threads = createAgentThreads(editor, elements.target, chat, {
    ...hooks,
    changed() {
      shown = "";
      render();
    },
  });
  const { usesT3 } = threads;
  const renderTasks = createTaskList(editor, elements.tasks, {
    ...hooks,
    canSend: () => threads.defaultTarget() !== null,
    send: (message, title) => threads.handOver(message, { title }, usesT3() ? elements.target.value : threads.defaultTarget()!),
  });

  const isOpen = (): boolean => !panel.classList.contains("hidden");

  const setOpen = (open: boolean): void => {
    panel.classList.toggle("hidden", !open);
    toggle.classList.toggle("active", open);
    toggle.setAttribute("aria-expanded", String(open));
    if (!open && editor.tool === "tag") editor.tool = "select";
    if (open) {
      input.focus();
      void threads.load();
    }
    editor.emit();
  };

  const say = (text: string, over: Pick<ChatMessage, "status" | "preview"> = {}): void => {
    chat.add({ role: "agent", text, ...over });
  };

  const tagLabels = (): TagLabel[] => editor.tags.map((id) => ({ id, name: findNode(editor.doc.root, id)?.name ?? "" }));

  const renderTags = (): void => {
    elements.tags.replaceChildren(
      ...tagLabels().map((tag, index) => {
        const node = chat.chip(tag, index + 1);
        const remove = button("min-w-6 min-h-6 -my-0.75 p-0", "×", () => editor.toggleTag(tag.id));
        remove.setAttribute("aria-label", m.agent_untag({ name: tag.name }));
        node.append(remove);
        return node;
      }),
    );
    const count = editor.tags.length;
    elements.tags.classList.toggle("hidden", count === 0);
    const tagged = count > 0;
    const selected = editor.selection.size > 0;
    elements.hint.textContent = tagged
      ? usesT3()
        ? m.agent_hint_tagged_t3()
        : m.agent_hint_tagged()
      : selected
        ? usesT3()
          ? m.agent_hint_selection_t3()
          : m.agent_hint_selection()
        : "";
    input.placeholder = usesT3() ? m.agent_input_placeholder_t3() : m.agent_input_placeholder();
    elements.pick.classList.toggle("active", editor.tool === "tag");
    elements.pick.setAttribute("aria-pressed", String(editor.tool === "tag"));
    elements.task.disabled = count === 0 && editor.selection.size === 0;
  };

  const render = (): void => {
    if (!isOpen()) return;
    renderHistory();
    threads.followProject();
    const state = `${editor.docRevision}|${editor.tags.join()}|${editor.tool === "tag"}|${editor.selection.size > 0}|${elements.target.value}`;
    if (state === shown) return;
    shown = state;
    renderTags();
    renderTasks();
  };

  /** Reads the input once it can be acted on, and shows it in the chat. */
  const take = (): { prompt: string; named: string; ids: string[] } | null => {
    const text = input.value.trim();
    if (!text) return null;
    const mentions = resolveMentions(editor.doc, text, editor.tags);
    if (mentions.unknown.length > 0) {
      hooks.toast(m.agent_untag_unknown({ name: mentions.unknown.join(", ") }), "warning");
      return null;
    }
    input.value = "";
    if (editor.tool === "tag") editor.tool = "select";
    chat.add({ role: "user", text, tags: tagLabels() });
    return { prompt: mentions.prompt, named: mentions.named, ids: editor.tags.length > 0 ? mentions.ids : editor.selectedIds() };
  };

  const saveTask = (ids: string[], text: string): void => {
    const before = structuredClone(editor.doc);
    let changed = false;
    editor.update((doc) => {
      for (const id of ids) {
        const node = findNode(doc.root, id);
        if (node) {
          node.task = node.task ? `${node.task}\n${text}` : text;
          changed = true;
        }
      }
    });
    if (changed) recordHistory({ title: text, kind: "task", before, after: structuredClone(editor.doc), changedIds: ids });
    editor.setTags([]);
  };

  const askT3 = async (): Promise<void> => {
    const text = input.value.trim();
    if (!text) return;
    const { unknown, named } = resolveMentions(editor.doc, text, editor.tags);
    if (unknown.length > 0) return hooks.toast(m.agent_untag_unknown({ name: unknown.join(", ") }), "warning");
    const ids = editor.tags.length > 0 ? editor.tags : editor.selectedIds();
    const file = editor.file ? `${editor.file.project}/${editor.file.path}` : undefined;
    const message = describeLayers(
      editor.doc,
      editor.layout(),
      ids.map((id) => ({ id })),
      { file, prompt: text },
    );
    input.disabled = true;
    const isSent = await threads.handOver(message, { title: named, said: { text, tags: tagLabels() } }, elements.target.value);
    input.disabled = false;
    if (!isSent) return;
    input.value = "";
    if (editor.tool === "tag") editor.tool = "select";
    editor.setTags([]);
  };

  const submitPrompt = async (): Promise<void> => {
    if (usesT3()) return askT3();
    const request = take();
    if (!request) return;
    const { prompt, named, ids } = request;
    const base = structuredClone(editor.doc);
    const result = runAgent(prompt, editor.doc, ids);
    if (result.isUnknown && editor.tags.length > 0) {
      saveTask(ids, named);
      say(m.agent_cannot_do({ target: m.agent_task_target({ count: ids.length }) }));
      return;
    }
    const isChanged = JSON.stringify(result.doc) !== JSON.stringify(base);
    const changes = isChanged ? diffDocuments(base, result.doc) : [];
    if (changes.length > 0) {
      editor.setTags([]);
      say(result.reply, {
        preview: {
          changes,
          selected: new Set(changes.map((change) => change.id)),
          base,
          after: result.doc,
          changedIds: result.changedIds,
          state: "open",
          prompt: named || prompt,
        },
      });
      return;
    }
    if (isChanged) {
      editor.update((doc) => Object.assign(doc, result.doc));
      const survivors = result.changedIds.filter((id) => findNode(editor.doc.root, id));
      if (survivors.length > 0) editor.select(survivors);
      editor.setTags([]);
      recordHistory({ title: named || prompt, kind: "changes", before: base, after: structuredClone(editor.doc), changedIds: survivors });
    }
    say(result.reply, isChanged ? { status: "review" } : {});
  };

  const runStarter = (prompt: string): void => {
    if (input.disabled) return;
    input.value = prompt;
    void submitPrompt();
  };
  const promptHost = elements.prompts ?? el("div", "flex flex-wrap gap-1 pb-0.5");
  if (!elements.prompts) {
    promptHost.setAttribute("role", "group");
    promptHost.setAttribute("aria-label", m.starter_prompts());
    form.prepend(promptHost);
  }
  promptHost.replaceChildren(
    ...STARTER_PROMPTS.map((prompt) => {
      const label = prompt.label;
      const chip = button(
        "starter-prompt border border-base-300 rounded-xl bg-base-100 text-muted py-0.5 px-1.75 text-xs leading-[1.4] whitespace-nowrap hover:border-[color:color-mix(in_srgb,var(--accent)_40%,var(--border))] hover:bg-primary-soft hover:text-primary focus-visible:border-[color:color-mix(in_srgb,var(--accent)_40%,var(--border))] focus-visible:bg-primary-soft focus-visible:text-primary",
        label,
        () => runStarter(prompt.prompt),
        prompt.title,
      );
      chip.dataset.prompt = prompt.id;
      chip.setAttribute("aria-label", m.agent_starter_aria({ label }));
      return chip;
    }),
  );

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void submitPrompt();
  });

  elements.task.addEventListener("click", () => {
    if (!input.value.trim()) {
      hooks.toast(m.agent_write_first(), "warning");
      input.focus();
      return;
    }
    const request = take();
    if (!request) return;
    saveTask(request.ids, request.named);
    say(m.agent_saved_on({ target: m.agent_task_target({ count: request.ids.length }) }));
  });

  input.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    form.requestSubmit();
  });

  elements.pick.addEventListener("click", () => {
    editor.tool = editor.tool === "tag" ? "select" : "tag";
    editor.emit();
  });
  toggle.addEventListener("click", () => setOpen(!isOpen()));
  elements.close.addEventListener("click", () => setOpen(false));

  return {
    open: () => setOpen(true),
    isOpen,
    tagSelection() {
      const ids = editor.selectedIds();
      if (ids.length === 0) editor.tool = "tag";
      else editor.setTags([...editor.tags, ...ids.filter((id) => !editor.tags.includes(id))]);
      setOpen(true);
    },
    render,
  };
}
