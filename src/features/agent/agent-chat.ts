// The chat of the agent panel, with the changes an agent suggests.

import { findNode, type DesignDoc } from "../../core/design/model.ts";
import { m } from "../../paraglide/messages.js";
import type { Editor } from "../../core/editing/state.ts";
import type { ThreadInfo } from "../../api/agents.ts";
import { renderMarkdown } from "../../exchange/documents/markdown.ts";
import type { Toast } from "../../ui/alert.ts";
import { button, el } from "../../ui/dom.ts";
import { applyAgentChanges, kindLabel, type AgentChange } from "./agent-diff.ts";
import { showGlyph } from "../../ui/glyphs.ts";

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
  /** The instruction that produced these changes, shown in task history. */
  prompt?: string;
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

export interface AgentChatHost {
  toast: Toast;
  jump(id: string): void;
  /** Called when a preview was applied, with the before and after documents. */
  applied?(info: { prompt: string; before: DesignDoc; after: DesignDoc; changedIds: string[] }): void;
}

export function createAgentChat(editor: Editor, container: HTMLElement, host: AgentChatHost): AgentChat {
  const messages: ChatMessage[] = [];

  const chip = (tag: TagLabel, number: number): HTMLElement => {
    const node = el("span", "agent-tag");
    const go = button("agent-tag-name", `@${number} ${tag.name}`, () =>
      findNode(editor.doc.root, tag.id) ? host.jump(tag.id) : host.toast(m.agent_layer_gone(), "warning"),
    );
    go.title = tag.name;
    node.append(go);
    return node;
  };

  const applyPreview = (message: ChatMessage, preview: AgentPreview): void => {
    const before = structuredClone(editor.doc);
    const { doc, applied, skipped } = applyAgentChanges(preview.base, preview.after, preview.selected, editor.doc);
    if (applied === 0) {
      host.toast(skipped.length > 0 ? m.agent_preview_no_longer_fit() : m.agent_preview_nothing_to_apply(), "warning");
      return;
    }
    const changes = m.count_changes({ count: applied });
    editor.replaceDoc(doc, { label: applied === 1 ? m.agent_preview_applied_one() : m.agent_preview_applied_many({ count: applied }) });
    const survivors = preview.changedIds.filter((id) => findNode(editor.doc.root, id));
    const appliedIds = preview.changes
      .filter((change) => preview.selected.has(change.id))
      .flatMap((change) => change.nodeIds)
      .filter((id) => findNode(editor.doc.root, id));
    const selectedIds = appliedIds.length > 0 ? [...new Set(appliedIds)] : survivors;
    if (selectedIds.length > 0) editor.select(selectedIds);
    const after = structuredClone(editor.doc);
    preview.state = "applied";
    message.status = "review";
    host.applied?.({ prompt: preview.prompt ?? message.text, before, after, changedIds: selectedIds });
    render();
    host.toast(
      skipped.length > 0 ? m.agent_preview_applied_skipped({ changes, count: skipped.length }) : m.agent_preview_applied_undo({ changes }),
      skipped.length > 0 ? "warning" : "success",
    );
  };

  const changeRow = (change: AgentChange, preview: AgentPreview): HTMLElement => {
    const selected = preview.selected.has(change.id);
    const row = el("div", `diff-row ${change.kind} ${selected ? "accepted" : "rejected"}`);
    row.title = change.path;
    const locked = preview.state === "applied";
    const box = el("input");
    box.type = "checkbox";
    box.className = "diff-check";
    box.checked = selected;
    box.disabled = locked;
    box.setAttribute("aria-label", `${kindLabel(change.kind)} ${change.name}`);
    box.addEventListener("change", () => {
      if (box.checked) preview.selected.add(change.id);
      else preview.selected.delete(change.id);
      render();
    });
    const main = el("span", "diff-main");
    const head = el("span", "diff-head");
    head.append(el("span", `diff-kind ${change.kind}`, kindLabel(change.kind)), el("strong", "", change.name));
    if (change.path && change.path !== change.name) head.append(el("span", "diff-path", change.path));
    main.append(head, el("span", "diff-details", change.details.join(" · ")));
    const choices = el("span", "diff-choices");
    const accept = button("diff-choice accept", m.agent_accept(), () => {
      preview.selected.add(change.id);
      render();
    });
    accept.setAttribute("aria-pressed", String(selected));
    accept.setAttribute("aria-label", m.agent_apply_aria({ name: change.name }));
    accept.disabled = locked;
    const reject = button("diff-choice reject", m.agent_reject(), () => {
      preview.selected.delete(change.id);
      render();
    });
    reject.setAttribute("aria-pressed", String(!selected));
    reject.setAttribute("aria-label", m.agent_reject_aria({ name: change.name }));
    reject.disabled = locked;
    choices.append(accept, reject);
    row.append(box, main, choices);
    return row;
  };

  const renderPreview = (bubble: HTMLElement, message: ChatMessage, preview: AgentPreview): void => {
    if (preview.state === "discarded") {
      const meta = el("div", "msg-meta");
      meta.append(el("span", "", m.agent_preview_discarded()));
      bubble.append(meta);
      return;
    }
    bubble.classList.add("has-diff");
    const diff = el("div", `msg-diff${preview.state === "applied" ? " applied" : ""}`);
    diff.append(...preview.changes.map((change) => changeRow(change, preview)));
    bubble.append(diff);
    if (preview.state === "applied") return;
    const count = preview.selected.size;
    const apply = button(
      "btn btn-primary btn-xs",
      count === preview.changes.length ? m.agent_preview_apply({ count }) : m.agent_preview_apply_of({ count, total: preview.changes.length }),
      () => applyPreview(message, preview),
    );
    apply.disabled = count === 0;
    apply.title = m.agent_preview_apply_title();
    const discard = button("btn btn-outline btn-xs", m.agent_preview_discard(), () => {
      preview.state = "discarded";
      render();
    });
    const actions = el("div", "diff-actions");
    actions.append(apply, discard, el("span", "hint", m.agent_preview_note()));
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
              message.thread.isWorking ? m.agent_working_status() : message.thread.isWaiting ? m.agent_waiting_status() : m.agent_done_status(),
            ),
          );
          if (message.thread.link) {
            const link = el("a", "btn btn-link btn-xs");
            showGlyph(link, "open", m.agent_open_t3());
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
          const resolve = button(`review-btn${isOpenReview ? "" : " done"}`, isOpenReview ? m.agent_preview_resolve() : m.agent_preview_done(), () => {
            message.status = isOpenReview ? "resolved" : "review";
            render();
          });
          meta.append(el("span", "", isOpenReview ? m.agent_preview_to_review() : m.agent_preview_resolved()), resolve);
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
