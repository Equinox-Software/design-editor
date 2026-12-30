// The agent panel: the layers tagged for the next instruction, the chat with
// the built-in agent or a coding agent in a thread, starter prompts, the tasks
// left on layers and a session history of what was changed.

import { findNode } from "../../core/design/tree.ts";
import type { Editor } from "../../core/editing/state.ts";
import { describeLayers, resolveMentions } from "../../core/flow/agent-tags.ts";
import { m } from "../../paraglide/messages.js";
import { CHIP_REMOVE } from "../../ui/classes.ts";
import { button } from "../../ui/dom.ts";
import { type ChatMessage, createAgentChat, type TagLabel } from "./agent-chat.ts";
import { createAgentChoice, type ThreadTarget } from "./agent-choice.ts";
import { createAgentHistory, type RecordAgentInput } from "./agent-history.ts";
import { KIND_TEXTS } from "./agent-kinds.ts";
import { createTaskList, designPath } from "./agent-tasks.ts";
import { createHandOver, type ThreadHost } from "./agent-threads.ts";
import { createAgentWork, type Outcome, type Request } from "./agent-work.ts";
import { createHistoryList } from "./history-list.ts";
import { starterButtons } from "./starter-prompts.ts";

export interface AgentElements {
  panel: HTMLElement;
  toggle: HTMLButtonElement;
  /** Who gets the instruction. */
  target: HTMLSelectElement;
  close: HTMLButtonElement;
  tasks: HTMLElement;
  messages: HTMLElement;
  history: HTMLElement;
  form: HTMLFormElement;
  prompts: HTMLElement;
  tags: HTMLElement;
  input: HTMLTextAreaElement;
  hint: HTMLElement;
  pick: HTMLButtonElement;
  task: HTMLButtonElement;
}

export interface AgentHooks extends ThreadHost {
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

export function createAgentView(editor: Editor, elements: AgentElements, hooks: AgentHooks): AgentView {
  const { panel, toggle, input, form, target } = elements;
  /** What the panel was last drawn for. */
  let shown = "";

  const history = createAgentHistory();
  const renderHistory = createHistoryList(editor, history, elements.history, hooks);
  const record = (entry: RecordAgentInput): void => {
    if (history.record(entry)) renderHistory();
  };
  const work = createAgentWork(editor, record);
  const chat = createAgentChat(editor, elements.messages, {
    toast: hooks.toast,
    jump: hooks.jump,
    applied: ({ prompt, ...change }) => record({ title: prompt, kind: "changes", ...change }),
  });
  const choice = createAgentChoice(editor, target, () => {
    shown = "";
    render();
  });
  const handOver = createHandOver(editor, choice, chat, hooks);
  const renderTasks = createTaskList(editor, elements.tasks, {
    ...hooks,
    canSend: () => choice.usualTarget() !== null,
    send: (message, title) => handOver(message, { title }, choice.target() ?? choice.usualTarget()!),
  });

  // ------------------------------------------------------------ opening

  const isOpen = (): boolean => !panel.classList.contains("hidden");

  const stopTagging = (): void => {
    if (editor.tool === "tag") editor.tool = "select";
  };

  const setOpen = (open: boolean): void => {
    panel.classList.toggle("hidden", !open);
    toggle.classList.toggle("active", open);
    toggle.setAttribute("aria-expanded", String(open));
    if (open) {
      input.focus();
      void choice.load();
    } else stopTagging();
    editor.emit();
  };

  // ------------------------------------------------------------ tags

  const tagLabels = (): TagLabel[] => editor.tags.map((id) => ({ id, name: findNode(editor.doc.root, id)?.name ?? "" }));

  const tagChip = (tag: TagLabel, index: number): HTMLElement => {
    const remove = button(CHIP_REMOVE, "×", () => editor.toggleTag(tag.id));
    remove.setAttribute("aria-label", m.agent_untag({ name: tag.name }));
    const chip = chat.chip(tag, index + 1);
    chip.append(remove);
    return chip;
  };

  const hintText = (): string => {
    const texts = KIND_TEXTS[choice.kind()];
    if (editor.tags.length > 0) return texts.taggedHint();
    return editor.selection.size > 0 ? texts.selectionHint() : "";
  };

  const renderInput = (): void => {
    const isTagging = editor.tool === "tag";
    elements.tags.replaceChildren(...tagLabels().map(tagChip));
    elements.tags.classList.toggle("hidden", editor.tags.length === 0);
    elements.hint.textContent = hintText();
    input.placeholder = KIND_TEXTS[choice.kind()].placeholder();
    elements.pick.classList.toggle("active", isTagging);
    elements.pick.setAttribute("aria-pressed", String(isTagging));
    elements.task.disabled = editor.tags.length === 0 && editor.selection.size === 0;
  };

  const render = (): void => {
    if (!isOpen()) return;
    renderHistory();
    choice.followProject();
    const state = `${editor.docRevision}|${editor.tags.join()}|${editor.tool === "tag"}|${editor.selection.size > 0}|${target.value}`;
    if (state === shown) return;
    shown = state;
    renderInput();
    renderTasks();
  };

  // ------------------------------------------------------------ instructions

  const say = (text: string, over: Pick<ChatMessage, "status" | "suggestion"> = {}): void => chat.add({ role: "agent", text, ...over });

  /** Reads the input; null when it is empty or names tags that do not exist. */
  const readInput = (): (Request & { text: string }) | null => {
    const text = input.value.trim();
    if (!text) return null;
    const { unknown, prompt, named, ids } = resolveMentions(editor.doc, text, editor.tags);
    if (unknown.length === 0) return { text, prompt, named, ids: editor.tags.length > 0 ? ids : editor.selectedIds() };
    hooks.toast(m.agent_untag_unknown({ name: unknown.join(", ") }), "warning");
    return null;
  };

  const clearInput = (): void => {
    input.value = "";
    stopTagging();
  };

  /** Moves the instruction from the input to the chat. */
  const takeInput = (): Request | null => {
    const request = readInput();
    if (!request) return null;
    clearInput();
    chat.add({ role: "user", text: request.text, tags: tagLabels() });
    return request;
  };

  const askThread = async (thread: ThreadTarget): Promise<void> => {
    const request = readInput();
    if (!request) return;
    const { text, named } = request;
    const layers = editor.tags.length > 0 ? editor.tags : editor.selectedIds();
    const message = describeLayers(
      editor.doc,
      editor.layout(),
      layers.map((id) => ({ id })),
      { file: designPath(editor), prompt: text },
    );
    input.disabled = true;
    const isSent = await handOver(message, { title: named, said: { text, tags: tagLabels() } }, thread);
    input.disabled = false;
    if (!isSent) return;
    clearInput();
    editor.setTags([]);
  };

  const showOutcome = (outcome: Outcome, { ids }: Request): void => {
    switch (outcome.kind) {
      case "saved":
        return say(m.agent_cannot_do({ target: m.agent_task_target({ count: ids.length }) }));
      case "suggested":
        return say(outcome.reply, { suggestion: outcome.suggestion });
      case "changed":
        return say(outcome.reply, { status: "review" });
      case "answered":
        return say(outcome.reply);
    }
  };

  const submit = async (): Promise<void> => {
    const thread = choice.target();
    if (thread) return askThread(thread);
    const request = takeInput();
    if (request) showOutcome(work.carryOut(request), request);
  };

  const saveAsTask = (): void => {
    if (!input.value.trim()) {
      hooks.toast(m.agent_write_first(), "warning");
      input.focus();
      return;
    }
    const request = takeInput();
    if (!request) return;
    work.saveTask(request);
    say(m.agent_saved_on({ target: m.agent_task_target({ count: request.ids.length }) }));
  };

  const askStarter = (prompt: string): void => {
    if (input.disabled) return;
    input.value = prompt;
    void submit();
  };

  elements.prompts.replaceChildren(...starterButtons(askStarter));
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void submit();
  });
  input.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    form.requestSubmit();
  });
  elements.task.addEventListener("click", saveAsTask);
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
      else editor.setTags([...new Set([...editor.tags, ...ids])]);
      setOpen(true);
    },
    render,
  };
}
