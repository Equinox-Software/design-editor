// The agent panel: the layers tagged for the next instruction, the chat with
// the built-in agent or a coding agent in T3 Code, and the tasks left on layers.

import { button } from "../../ui/dom.ts";
import type { Editor } from "../../core/state.ts";
import { findNode } from "../../core/model.ts";
import { describeLayers, resolveMentions } from "../../core/agent-tags.ts";
import { runAgent } from "./agent.ts";
import { createAgentChat, type ChatMessage, type TagLabel } from "./agent-chat.ts";
import { diffDocuments } from "./agent-diff.ts";
import { createTaskList } from "./agent-tasks.ts";
import { createAgentThreads, type ThreadHost } from "./agent-threads.ts";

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

export function createAgentView(editor: Editor, elements: AgentElements, hooks: AgentHooks): AgentView {
  const { panel, toggle, input, form } = elements;
  /** What the panel was last drawn for. */
  let shown = "";
  const chat = createAgentChat(editor, elements.messages, hooks);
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
        const remove = button("agent-tag-remove", "×", () => editor.toggleTag(tag.id));
        remove.setAttribute("aria-label", `Remove the tag of ${tag.name}`);
        node.append(remove);
        return node;
      }),
    );
    const count = editor.tags.length;
    elements.tags.classList.toggle("hidden", count === 0);
    const about = count > 0 ? "the tagged layers" : editor.selection.size > 0 ? "your selection" : "";
    elements.hint.textContent = about && (usesT3() ? `With ${about}` : `Acts on ${about}`);
    input.placeholder = usesT3() ? "What should T3 Code do?" : "Ask the agent to change the design";
    elements.pick.classList.toggle("active", editor.tool === "tag");
    elements.pick.setAttribute("aria-pressed", String(editor.tool === "tag"));
    elements.task.disabled = count === 0 && editor.selection.size === 0;
  };

  const render = (): void => {
    if (!isOpen()) return;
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
      hooks.toast(`${mentions.unknown.join(", ")} is not tagged`, "warning");
      return null;
    }
    input.value = "";
    if (editor.tool === "tag") editor.tool = "select";
    chat.add({ role: "user", text, tags: tagLabels() });
    return { prompt: mentions.prompt, named: mentions.named, ids: editor.tags.length > 0 ? mentions.ids : editor.selectedIds() };
  };

  const saveTask = (ids: string[], text: string): void => {
    editor.update((doc) => {
      for (const id of ids) {
        const node = findNode(doc.root, id);
        if (node) node.task = node.task ? `${node.task}\n${text}` : text;
      }
    });
    editor.setTags([]);
  };

  const askT3 = async (): Promise<void> => {
    const text = input.value.trim();
    if (!text) return;
    const { unknown, named } = resolveMentions(editor.doc, text, editor.tags);
    if (unknown.length > 0) return hooks.toast(`${unknown.join(", ")} is not tagged`, "warning");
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

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (usesT3()) return void askT3();
    const request = take();
    if (!request) return;
    const { prompt, named, ids } = request;
    const base = structuredClone(editor.doc);
    const result = runAgent(prompt, editor.doc, ids);
    if (result.isUnknown && editor.tags.length > 0) {
      saveTask(ids, named);
      say(
        `I cannot do this myself, so I left it as a task on ${ids.length === 1 ? "the layer" : `${ids.length} layers`}. It is saved in the design for your coding agent.`,
      );
      return;
    }
    const isChanged = JSON.stringify(result.doc) !== JSON.stringify(base);
    const changes = isChanged ? diffDocuments(base, result.doc) : [];
    if (changes.length > 0) {
      editor.setTags([]);
      say(result.reply, {
        preview: { changes, selected: new Set(changes.map((change) => change.id)), base, after: result.doc, changedIds: result.changedIds, state: "open" },
      });
      return;
    }
    if (isChanged) {
      editor.update((doc) => Object.assign(doc, result.doc));
      const survivors = result.changedIds.filter((id) => findNode(editor.doc.root, id));
      if (survivors.length > 0) editor.select(survivors);
      editor.setTags([]);
    }
    say(result.reply, isChanged ? { status: "review" } : {});
  });

  elements.task.addEventListener("click", () => {
    if (!input.value.trim()) {
      hooks.toast("Write what the coding agent should do first", "warning");
      input.focus();
      return;
    }
    const request = take();
    if (!request) return;
    saveTask(request.ids, request.named);
    say(`Saved as a task on ${request.ids.length === 1 ? "the layer" : `${request.ids.length} layers`}.`);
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
