// The agent panel: the layers tagged for the next instruction, the chat with
// the built-in agent or a coding agent in T3 Code, and the tasks left on layers.

import type { Level, Toast } from "../../ui/alert.ts";
import type { Editor } from "../../core/state.ts";
import { findNode, type DesignDoc } from "../../core/model.ts";
import { runAgent } from "./agent.ts";
import { applyAgentChanges, diffDocuments, type AgentChange } from "./agent-diff.ts";
import { describeLayers, resolveMentions, tasksOf } from "../../core/agent-tags.ts";
import { agentInfo, agentPlaces, continueThread, followThread, startThread, type AgentPlace, type ThreadInfo, type ThreadProgress } from "./coding-agents.ts";
import { glyphButton } from "../../ui/glyphs.ts";
import { renderMarkdown } from "../../exchange/markdown.ts";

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
  /** The thread in T3 Code this message is about. */
  thread?: ThreadInfo;
}

const BUILT_IN = "built-in";
const TARGET_KEY = "slate.agent";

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

export interface AgentHooks {
  toast: Toast;
  copy(text: string, what: string): void;
  jump(id: string): void;
  /** Brings the project file up to date; false when that did not work. */
  save(): Promise<boolean>;
  /** Opens a newer version of the project file. */
  refresh(): Promise<void>;
  /** An agent in T3 Code is done, has a question or stopped. */
  finished(title: string, text: string, thread: string, level: Level): void;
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
  let places: AgentPlace[] = [];
  /** The project the places were looked up for. */
  let project: string | null = null;

  const isOpen = (): boolean => !panel.classList.contains("hidden");

  const setOpen = (open: boolean): void => {
    panel.classList.toggle("hidden", !open);
    toggle.classList.toggle("active", open);
    toggle.setAttribute("aria-expanded", String(open));
    if (!open && editor.tool === "tag") editor.tool = "select";
    if (open) {
      input.focus();
      void loadPlaces();
    }
    editor.emit();
  };

  const usesT3 = (): boolean => /^(new|thread):/.test(elements.target.value);

  const showPlaces = (): void => {
    const wanted = elements.target.value || (localStorage.getItem(TARGET_KEY) ?? BUILT_IN);
    const option = (value: string, label: string): HTMLOptionElement => {
      const node = el("option", "", label);
      node.value = value;
      return node;
    };
    const threads = places.flatMap((place) => place.threads);
    const groups = [
      { label: "New T3 Code thread", options: places.map(({ place, label }) => option(`new:${place}`, `New thread in ${label}`)) },
      { label: "Go on in T3 Code", options: [...new Map(threads.map((thread) => [thread.id, thread])).values()].map((thread) => option(`thread:${thread.id}`, `${thread.title}${thread.isWorking ? " (working)" : ""}`)) },
    ].filter(({ options }) => options.length > 0);
    elements.target.replaceChildren(
      option(BUILT_IN, "Built-in agent"),
      ...groups.map(({ label, options }) => {
        const group = el("optgroup");
        group.label = label;
        group.append(...options);
        return group;
      }),
    );
    const values = [...elements.target.options].map(({ value }) => value);
    elements.target.value = values.includes(wanted) ? wanted : wanted.startsWith("new:") && values.length > 1 ? values[1] : BUILT_IN;
    elements.target.classList.toggle("hidden", places.length === 0);
    shown = "";
    render();
  };

  /** Looks up where T3 Code can work on the open design. */
  const loadPlaces = async (): Promise<void> => {
    const name = editor.file?.project ?? null;
    project = name;
    if (!name || !(await agentInfo())?.t3) return;
    // Asking T3 Code for its threads takes a moment, the choice of a new one should not.
    for (const withThreads of [false, true]) {
      if (!withThreads && places.length > 0) continue;
      const found = await agentPlaces(name, withThreads).catch(() => null);
      if (project !== name) return;
      if (!found) continue;
      places = found;
      showPlaces();
    }
  };

  /** Hands work to T3 Code and shows how it goes on. */
  const handOver = async (message: string, { title, said }: { title: string; said?: { text: string; tags: TagLabel[] } }, target: string): Promise<boolean> => {
    if (!(await hooks.save()) || !editor.file) return false;
    const { project: name, path } = editor.file;
    const instruction = { project: name, path, title, message };
    const known = places.flatMap((place) => place.threads).find(({ id }) => target === `thread:${id}`);
    let thread: ThreadInfo;
    try {
      if (known) await continueThread(known.id, instruction);
      thread = known ? Object.assign(known, { isWorking: true, isWaiting: false }) : await startThread(target.replace(/^new:/, ""), instruction);
    } catch (cause) {
      hooks.toast(`T3 Code: ${cause instanceof Error ? cause.message : String(cause)}`, "error");
      return false;
    }
    if (said) messages.push({ role: "user", ...said });
    if (!known) {
      const place = places.find((entry) => target === `new:${entry.place}`) ?? places[0];
      place.threads.unshift(thread);
      elements.target.value = "";
      showPlaces();
      elements.target.value = `thread:${thread.id}`;
      render();
    }
    const answer: ChatMessage = { role: "agent", text: "Working on it in T3 Code…", thread };
    messages.push(answer);
    renderMessages();
    const step = (progress: ThreadProgress): void => {
      Object.assign(thread, { title: progress.title, link: progress.link ?? thread.link, isWorking: progress.isWorking, isWaiting: progress.isWaiting });
      showPlaces();
      if (progress.reply) answer.text = progress.reply;
      else if (progress.error) answer.text = `T3 Code stopped: ${progress.error}`;
      else if (progress.isWaiting) answer.text = "The agent has a question. Answer it here or in T3 Code.";
      else if (!progress.isWorking) answer.text = "Finished.";
      renderMessages();
      if (!progress.isWorking) {
        const what = progress.error ? "stopped" : progress.isWaiting ? "has a question" : "is done";
        hooks.finished(`${progress.title || "The agent"} ${what}`, answer.text, thread.id, progress.error ? "error" : progress.isWaiting ? "warning" : "success");
      }
      if (editor.file?.project === name && editor.file.path === path) void hooks.refresh();
    };
    void followThread(thread.id, step).catch((cause: unknown) => {
      thread.isWorking = false;
      answer.text = cause instanceof Error ? cause.message : String(cause);
      renderMessages();
    });
    return true;
  };

  const say = (text: string, over: Pick<ChatMessage, "status" | "preview"> = {}): void => {
    messages.push({ role: "agent", text, ...over });
    renderMessages();
  };

  const tagLabels = (): TagLabel[] => editor.tags.map((id) => ({ id, name: findNode(editor.doc.root, id)?.name ?? "" }));

  const chip = (tag: TagLabel, number: number): HTMLElement => {
    const node = el("span", "agent-tag");
    const go = button("agent-tag-name", `@${number} ${tag.name}`, () => (findNode(editor.doc.root, tag.id) ? hooks.jump(tag.id) : hooks.toast("This layer does not exist any more", "warning")));
    go.title = tag.name;
    node.append(go);
    return node;
  };

  const applyPreview = (message: ChatMessage, preview: AgentPreview): void => {
    const { doc, applied, skipped } = applyAgentChanges(preview.base, preview.after, preview.selected, editor.doc);
    if (applied === 0) {
      hooks.toast(skipped.length > 0 ? "Those changes no longer fit the design" : "Nothing to apply", "warning");
      return;
    }
    const changes = `${applied} ${applied === 1 ? "change" : "changes"}`;
    editor.replaceDoc(doc, { label: applied === 1 ? "Applied agent change" : `Applied ${applied} agent changes` });
    const survivors = preview.changedIds.filter((id) => findNode(editor.doc.root, id));
    if (survivors.length > 0) editor.select(survivors);
    preview.state = "applied";
    message.status = "review";
    renderMessages();
    hooks.toast(skipped.length > 0 ? `Applied ${changes}, skipped ${skipped.length}` : `Applied ${changes} - Undo reverts it`, skipped.length > 0 ? "warning" : "success");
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
        const bubble = el("div", `msg ${message.role}`, message.thread ? "" : message.text);
        if (message.thread) {
          bubble.innerHTML = renderMarkdown(message.text);
          const meta = el("div", "msg-meta");
          meta.append(el("span", message.thread.isWorking ? "agent-working" : "", message.thread.isWorking ? "Working" : message.thread.isWaiting ? "Waiting for you" : "Done"));
          if (message.thread.link) {
            const link = el("a", "link-btn", "Open in T3 Code");
            Object.assign(link, { href: message.thread.link, target: "_blank", rel: "noreferrer" });
            meta.append(link);
          }
          bubble.append(meta);
        }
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
    const about = count > 0 ? "the tagged layers" : editor.selection.size > 0 ? "your selection" : "";
    elements.hint.textContent = about && (usesT3() ? `With ${about}` : `Acts on ${about}`);
    input.placeholder = usesT3() ? "What should T3 Code do?" : "Ask the agent to change the design";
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
    const what = tasks.length === 1 ? "Task" : `${tasks.length} tasks`;
    const describe = (): string => {
      const file = editor.file ? `${editor.file.project}/${editor.file.path}` : undefined;
      return describeLayers(editor.doc, editor.layout(), tasks.map((task) => ({ id: task.node.id, task: task.text })), { file });
    };
    const head = el("div", "agent-tasks-head");
    head.append(el("span", "", tasks.length === 1 ? "1 task for a coding agent" : `${what} for a coding agent`), glyphButton("link-btn", "copy", "Copy", "Copy", () => hooks.copy(describe(), what)));
    if (places.length > 0) {
      const send = button("link-btn", "Send to T3 Code", () => {
        send.disabled = true;
        const target = usesT3() ? elements.target.value : `new:${places[0].place}`;
        void handOver(`Do ${tasks.length === 1 ? "this task" : "these tasks"} of the design.\n\n${describe()}`, { title: what }, target).finally(() => (send.disabled = false));
      });
      head.append(send);
    }
    const rows = tasks.map((task) => {
      const row = el("div", "agent-task");
      const go = button("agent-task-go", "", () => hooks.jump(task.node.id));
      go.append(el("span", "agent-task-text", task.text), el("small", "", task.path));
      row.append(go, glyphButton("link-btn", "check", "Done", "Done", () => finishTask(task.node.id)));
      return row;
    });
    elements.tasks.replaceChildren(head, ...rows);
  };

  const render = (): void => {
    if (!isOpen()) return;
    if ((editor.file?.project ?? null) !== project) {
      places = [];
      void loadPlaces();
      showPlaces();
    }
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

  const askT3 = async (): Promise<void> => {
    const text = input.value.trim();
    if (!text) return;
    const { unknown, named } = resolveMentions(editor.doc, text, editor.tags);
    if (unknown.length > 0) return hooks.toast(`${unknown.join(", ")} is not tagged`, "warning");
    const ids = editor.tags.length > 0 ? editor.tags : editor.selectedIds();
    const file = editor.file ? `${editor.file.project}/${editor.file.path}` : undefined;
    const message = describeLayers(editor.doc, editor.layout(), ids.map((id) => ({ id })), { file, prompt: text });
    input.disabled = true;
    const isSent = await handOver(message, { title: named, said: { text, tags: tagLabels() } }, elements.target.value);
    input.disabled = false;
    if (!isSent) return;
    input.value = "";
    if (editor.tool === "tag") editor.tool = "select";
    editor.setTags([]);
  };

  elements.target.addEventListener("change", () => {
    // A thread belongs to one project, so only the kind of agent is kept.
    localStorage.setItem(TARGET_KEY, elements.target.value.startsWith("thread:") ? "new:code" : elements.target.value);
    render();
  });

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
