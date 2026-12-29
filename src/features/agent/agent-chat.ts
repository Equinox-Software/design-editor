// The chat of the agent panel, with the changes an agent suggests.

import { findNode, type DesignDoc } from "../../core/model.ts";
import type { Editor } from "../../core/state.ts";
import type { ThreadInfo } from "../../api/agents.ts";
import { renderMarkdown } from "../../exchange/markdown.ts";
import type { Toast } from "../../ui/alert.ts";
import { button, el } from "../../ui/dom.ts";
import { applyAgentChanges, type AgentChange } from "./agent-diff.ts";

export interface TagLabel {
  id: string;
  name: string;
}

/** Changes the agent suggests; nothing touches the design until they are applied. */
export interface AgentPreview {
  changes: AgentChange[];
  selected: Set<string>;
  base: DesignDoc;
  after: DesignDoc;
  changedIds: string[];
  state: "open" | "applied" | "discarded";
}

export interface ChatMessage {
  role: "user" | "agent";
  text: string;
  tags?: TagLabel[];
  status?: "review" | "resolved";
  preview?: AgentPreview;
  /** The thread in T3 Code this message is about. */
  thread?: ThreadInfo;
}

export interface AgentChat {
  add(message: ChatMessage): void;
  /** Shows what changed in the messages. */
  render(): void;
  /** A tagged layer, to jump to. */
  chip(tag: TagLabel, number: number): HTMLElement;
}

export function createAgentChat(editor: Editor, container: HTMLElement, host: { toast: Toast; jump(id: string): void }): AgentChat {
  const messages: ChatMessage[] = [];

  const chip = (tag: TagLabel, number: number): HTMLElement => {
    const node = el("span", "agent-tag");
    const go = button("agent-tag-name", `@${number} ${tag.name}`, () =>
      findNode(editor.doc.root, tag.id) ? host.jump(tag.id) : host.toast("This layer does not exist any more", "warning"),
    );
    go.title = tag.name;
    node.append(go);
    return node;
  };

  const applyPreview = (message: ChatMessage, preview: AgentPreview): void => {
    const { doc, applied, skipped } = applyAgentChanges(preview.base, preview.after, preview.selected, editor.doc);
    if (applied === 0) {
      host.toast(skipped.length > 0 ? "Those changes no longer fit the design" : "Nothing to apply", "warning");
      return;
    }
    const changes = `${applied} ${applied === 1 ? "change" : "changes"}`;
    editor.replaceDoc(doc, { label: applied === 1 ? "Applied agent change" : `Applied ${applied} agent changes` });
    const survivors = preview.changedIds.filter((id) => findNode(editor.doc.root, id));
    if (survivors.length > 0) editor.select(survivors);
    preview.state = "applied";
    message.status = "review";
    render();
    host.toast(
      skipped.length > 0 ? `Applied ${changes}, skipped ${skipped.length}` : `Applied ${changes} - Undo reverts it`,
      skipped.length > 0 ? "warning" : "success",
    );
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
      render();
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
    const apply = button("primary-btn small", count === preview.changes.length ? `Apply ${count}` : `Apply ${count} of ${preview.changes.length}`, () =>
      applyPreview(message, preview),
    );
    apply.disabled = count === 0;
    apply.title = "Applies the chosen changes as one undoable step";
    const discard = button("ghost-btn small", "Discard", () => {
      preview.state = "discarded";
      render();
    });
    const actions = el("div", "diff-actions");
    actions.append(apply, discard, el("span", "hint", "Preview before applying"));
    bubble.append(actions);
  };

  const render = (): void => {
    container.replaceChildren(
      ...messages.map((message) => {
        const bubble = el("div", `msg ${message.role}`, message.thread ? "" : message.text);
        if (message.thread) {
          bubble.innerHTML = renderMarkdown(message.text);
          const meta = el("div", "msg-meta");
          meta.append(
            el(
              "span",
              message.thread.isWorking ? "agent-working" : "",
              message.thread.isWorking ? "Working" : message.thread.isWaiting ? "Waiting for you" : "Done",
            ),
          );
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
            render();
          });
          meta.append(el("span", "", isOpenReview ? "To review" : "Resolved"), resolve);
          bubble.append(meta);
        }
        return bubble;
      }),
    );
    container.scrollTop = container.scrollHeight;
  };

  return {
    add(message) {
      messages.push(message);
      render();
    },
    render,
    chip,
  };
}
