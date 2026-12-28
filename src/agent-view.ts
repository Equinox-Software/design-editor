// The agent panel: the layers tagged for the next instruction, the chat with
// the built-in agent and the tasks left on layers for a coding agent.

import type { Editor } from "./state.ts";
import { findNode, type DesignDoc } from "./model.ts";
import { runAgent } from "./agent.ts";
import { applyAgentChanges, diffDocuments, type AgentChange } from "./agent-diff.ts";
import { describeLayers, resolveMentions, tasksOf } from "./agent-tags.ts";

interface TagLabel {
  id: string;
  name: string;
}

/** Changes the agent suggests; nothing touches the design until they are applied. */
interface AgentPreview {
  changes: AgentChange[];
  selected: Set<string>;
  base: DesignDoc;
  after: DesignDoc;
  changedIds: string[];
  state: "open" | "applied" | "discarded";
}

interface ChatMessage {
  role: "user" | "agent";
  text: string;
  tags?: TagLabel[];
  status?: "review" | "resolved";
  preview?: AgentPreview;
}

export interface AgentElements {
  panel: HTMLElement;
  toggle: HTMLButtonElement;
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

export interface AgentHooks {
  toast(message: string): void;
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

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(className: string, text: string, run: () => void): HTMLButtonElement {
  const node = el("button", className, text);
  node.type = "button";
  node.addEventListener("click", run);
  return node;
}

export function createAgentView(editor: Editor, elements: AgentElements, hooks: AgentHooks): AgentView {
  const { panel, toggle, input, form } = elements;
  const messages: ChatMessage[] = [];
  let shown = "";

  const isOpen = (): boolean => !panel.classList.contains("hidden");

  const setOpen = (open: boolean): void => {
    panel.classList.toggle("hidden", !open);
    toggle.classList.toggle("active", open);
    toggle.setAttribute("aria-expanded", String(open));
    if (!open && editor.tool === "tag") editor.tool = "select";
    if (open) input.focus();
    editor.emit();
  };

  const say = (text: string, over: Pick<ChatMessage, "status" | "preview"> = {}): void => {
    messages.push({ role: "agent", text, ...over });
    renderMessages();
  };

  const tagLabels = (): TagLabel[] => editor.tags.map((id) => ({ id, name: findNode(editor.doc.root, id)?.name ?? "" }));

  const chip = (tag: TagLabel, number: number): HTMLElement => {
    const node = el("span", "agent-tag");
    const go = button("agent-tag-name", `@${number} ${tag.name}`, () => (findNode(editor.doc.root, tag.id) ? hooks.jump(tag.id) : hooks.toast("This layer does not exist any more")));
    go.title = tag.name;
    node.append(go);
    return node;
  };

  const applyPreview = (message: ChatMessage, preview: AgentPreview): void => {
    const { doc, applied, skipped } = applyAgentChanges(preview.base, preview.after, preview.selected, editor.doc);
    if (applied === 0) {
      hooks.toast(skipped.length > 0 ? "Those changes no longer fit the design" : "Nothing to apply");
      return;
    }
    const changes = `${applied} ${applied === 1 ? "change" : "changes"}`;
    editor.replaceDoc(doc, { label: applied === 1 ? "Applied agent change" : `Applied ${applied} agent changes` });
    const survivors = preview.changedIds.filter((id) => findNode(editor.doc.root, id));
    if (survivors.length > 0) editor.select(survivors);
    preview.state = "applied";
    message.status = "review";
    renderMessages();
    hooks.toast(skipped.length > 0 ? `Applied ${changes}, skipped ${skipped.length}` : `Applied ${changes} - Undo reverts it`);
  };

  const changeRow = (change: AgentChange, preview: AgentPreview): HTMLElement => {
    const row = el("label", `diff-row ${change.kind}`);
    row.title = change.path;
    const box = el("input");
    box.type = "checkbox";
    box.checked = preview.selected.has(change.id);
    box.disabled = preview.state === "applied";
    box.setAttribute("aria-label", `${change.kind} ${change.name}`);
    box.addEventListener("change", () => {
      if (box.checked) preview.selected.add(change.id);
      else preview.selected.delete(change.id);
      renderMessages();
    });
    const main = el("span", "diff-main");
    const head = el("span", "diff-head");
    head.append(el("span", `diff-kind ${change.kind}`, change.kind), el("strong", "", change.name));
    if (change.path && change.path !== change.name) head.append(el("span", "diff-path", change.path));
    main.append(head, el("span", "diff-details", change.details.join(" · ")));
    row.append(box, main);
    return row;
  };

  const renderPreview = (bubble: HTMLElement, message: ChatMessage, preview: AgentPreview): void => {
    if (preview.state === "discarded") {
      const meta = el("div", "msg-meta");
      meta.append(el("span", "", "Discarded"));
      bubble.append(meta);
      return;
    }
    bubble.classList.add("has-diff");
    const diff = el("div", `msg-diff${preview.state === "applied" ? " applied" : ""}`);
    diff.append(...preview.changes.map((change) => changeRow(change, preview)));
    bubble.append(diff);
    if (preview.state === "applied") return;
    const count = preview.selected.size;
    const apply = button("primary-btn small", count === preview.changes.length ? `Apply ${count}` : `Apply ${count} of ${preview.changes.length}`, () => applyPreview(message, preview));
    apply.disabled = count === 0;
    apply.title = "Applies the chosen changes as one undoable step";
    const discard = button("ghost-btn small", "Discard", () => {
      preview.state = "discarded";
      renderMessages();
    });
    const actions = el("div", "diff-actions");
    actions.append(apply, discard, el("span", "hint", "Preview before applying"));
    bubble.append(actions);
  };

  const renderMessages = (): void => {
    elements.messages.replaceChildren(
      ...messages.map((message) => {
        const bubble = el("div", `msg ${message.role}`, message.text);
        if (message.tags?.length) {
          const tags = el("div", "agent-tags");
          tags.append(...message.tags.map((tag, index) => chip(tag, index + 1)));
          bubble.prepend(tags);
        }
        if (message.preview) renderPreview(bubble, message, message.preview);
        if (message.status) {
          const meta = el("div", "msg-meta");
          const isOpenReview = message.status === "review";
          const resolve = button(`review-btn${isOpenReview ? "" : " done"}`, isOpenReview ? "Resolve" : "Done", () => {
            message.status = isOpenReview ? "resolved" : "review";
            renderMessages();
          });
          meta.append(el("span", "", isOpenReview ? "To review" : "Resolved"), resolve);
          bubble.append(meta);
        }
        return bubble;
      }),
    );
    elements.messages.scrollTop = elements.messages.scrollHeight;
  };

  const renderTags = (): void => {
    elements.tags.replaceChildren(
      ...tagLabels().map((tag, index) => {
        const node = chip(tag, index + 1);
        const remove = button("agent-tag-remove", "×", () => editor.toggleTag(tag.id));
        remove.setAttribute("aria-label", `Remove the tag of ${tag.name}`);
        node.append(remove);
        return node;
      }),
    );
    const count = editor.tags.length;
    elements.tags.classList.toggle("hidden", count === 0);
    elements.hint.textContent = count > 0 ? "Acts on the tagged layers" : editor.selection.size > 0 ? "Acts on your selection" : "";
    elements.pick.classList.toggle("active", editor.tool === "tag");
    elements.pick.setAttribute("aria-pressed", String(editor.tool === "tag"));
    elements.task.disabled = count === 0 && editor.selection.size === 0;
  };

  const finishTask = (id: string): void =>
    editor.update((doc) => {
      const node = findNode(doc.root, id);
      if (node) delete node.task;
    });

  const renderTasks = (): void => {
    const tasks = tasksOf(editor.doc);
    elements.tasks.classList.toggle("hidden", tasks.length === 0);
    if (tasks.length === 0) return;
    const head = el("div", "agent-tasks-head");
    head.append(
      el("span", "", `${tasks.length} ${tasks.length === 1 ? "task" : "tasks"} for a coding agent`),
      button("link-btn", "Copy", () => {
        const file = editor.file ? `${editor.file.project}/${editor.file.path}` : undefined;
        const text = describeLayers(editor.doc, editor.layout(), tasks.map((task) => ({ id: task.node.id, task: task.text })), { file });
        hooks.copy(text, tasks.length === 1 ? "Task" : `${tasks.length} tasks`);
      }),
    );
    const rows = tasks.map((task) => {
      const row = el("div", "agent-task");
      const go = button("agent-task-go", "", () => hooks.jump(task.node.id));
      go.append(el("span", "agent-task-text", task.text), el("small", "", task.path));
      row.append(go, button("link-btn", "Done", () => finishTask(task.node.id)));
      return row;
    });
    elements.tasks.replaceChildren(head, ...rows);
  };

  const render = (): void => {
    if (!isOpen()) return;
    const state = `${editor.docRevision}|${editor.tags.join()}|${editor.tool === "tag"}|${editor.selection.size > 0}`;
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
      hooks.toast(`${mentions.unknown.join(", ")} is not tagged`);
      return null;
    }
    input.value = "";
    if (editor.tool === "tag") editor.tool = "select";
    messages.push({ role: "user", text, tags: tagLabels() });
    renderMessages();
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

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const request = take();
    if (!request) return;
    const { prompt, named, ids } = request;
    const base = structuredClone(editor.doc);
    const result = runAgent(prompt, editor.doc, ids);
    if (result.isUnknown && editor.tags.length > 0) {
      saveTask(ids, named);
      say(`I cannot do this myself, so I left it as a task on ${ids.length === 1 ? "the layer" : `${ids.length} layers`}. It is saved in the design for your coding agent.`);
      return;
    }
    const isChanged = JSON.stringify(result.doc) !== JSON.stringify(base);
    const changes = isChanged ? diffDocuments(base, result.doc) : [];
    if (changes.length > 0) {
      editor.setTags([]);
      say(result.reply, { preview: { changes, selected: new Set(changes.map((change) => change.id)), base, after: result.doc, changedIds: result.changedIds, state: "open" } });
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
      hooks.toast("Write what the coding agent should do first");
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
