// The chat of the agent panel, with the changes an agent suggests.

import type { DesignDoc } from "../../core/design/model.ts";
import { m } from "../../paraglide/messages.js";
import type { Editor } from "../../core/editing/state.ts";
import type { ThreadInfo } from "../../api/agents.ts";
import { renderMarkdown } from "../../exchange/documents/markdown.ts";
import type { Toast } from "../../ui/alert.ts";
import { CHIP } from "../../ui/classes.ts";
import { button, el } from "../../ui/dom.ts";
import { applyAgentChanges, kindLabel, type AgentChange } from "./agent-diff.ts";
import { showGlyph } from "../../ui/glyphs.ts";
import { findNode } from "../../core/design/tree.ts";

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
    const node = el("span", CHIP);
    const go = button("agent-tag-name min-w-0 py-0.5 px-1.5 truncate", `@${number} ${tag.name}`, () =>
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
    const row = el(
      "div",
      `diff-row [.msg-diff.applied_&]:opacity-86 flex items-start gap-1.75 py-1.5 px-2 border-t border-t-base-300 text-sm leading-[1.35] first:border-t-0 [&_input]:mt-0.5 [&_input]:mb-0 [&_input]:mx-0 [&_input]:accent-primary [&_input]:flex-none [&_input]:disabled:cursor-default cursor-default [&.rejected]:opacity-62 [&.accepted]:bg-primary-soft/28 ${change.kind} ${selected ? "accepted" : "rejected"}`,
    );
    row.title = change.path;
    const locked = preview.state === "applied";
    const box = el("input");
    box.type = "checkbox";
    box.className = "";
    box.checked = selected;
    box.disabled = locked;
    box.setAttribute("aria-label", `${kindLabel(change.kind)} ${change.name}`);
    box.addEventListener("change", () => {
      if (box.checked) preview.selected.add(change.id);
      else preview.selected.delete(change.id);
      render();
    });
    const main = el("span", "flex flex-col gap-0.5 min-w-0");
    const head = el("span", "flex items-center gap-1.5 flex-wrap");
    head.append(
      el(
        "span",
        `text-xs font-[650] uppercase tracking-[0.03em] py-px px-1.25 rounded-sm [&.added]:text-[color:#1b7f4c] [&.added]:bg-[color:rgba(76,175,125,0.16)] [&.removed]:text-[color:#b43c32] [&.removed]:bg-[color:rgba(217,108,79,0.16)] [&.changed]:text-[color:#8a5a00] [&.changed]:bg-[color:rgba(242,184,75,0.2)] ${change.kind}`,
        kindLabel(change.kind),
      ),
      el("strong", "", change.name),
    );
    if (change.path && change.path !== change.name) head.append(el("span", "text-xs text-muted wrap-anywhere", change.path));
    main.append(head, el("span", "text-xs text-muted wrap-anywhere", change.details.join(" · ")));
    const choices = el("span", "flex gap-0.75 flex-none ml-auto");
    const accept = button(
      "diff-choice accept border border-base-300 rounded-sm bg-transparent text-muted py-px px-1.25 text-xs leading-[1.35] hover:not-[:disabled]:border-primary hover:not-[:disabled]:text-base-content focus-visible:border-primary focus-visible:text-base-content aria-pressed:border-[color:color-mix(in_srgb,var(--success)_45%,var(--border))] aria-pressed:bg-[color:color-mix(in_srgb,var(--success)_14%,var(--surface))] aria-pressed:text-success disabled:opacity-55 disabled:cursor-default",
      m.agent_accept(),
      () => {
        preview.selected.add(change.id);
        render();
      },
    );
    accept.setAttribute("aria-pressed", String(selected));
    accept.setAttribute("aria-label", m.agent_apply_aria({ name: change.name }));
    accept.disabled = locked;
    const reject = button(
      "diff-choice reject border border-base-300 rounded-sm bg-transparent text-muted py-px px-1.25 text-xs leading-[1.35] hover:not-[:disabled]:border-primary hover:not-[:disabled]:text-base-content focus-visible:border-primary focus-visible:text-base-content aria-pressed:border-[color:color-mix(in_srgb,var(--danger)_40%,var(--border))] aria-pressed:bg-[color:color-mix(in_srgb,var(--danger)_10%,var(--surface))] aria-pressed:text-error disabled:opacity-55 disabled:cursor-default",
      m.agent_reject(),
      () => {
        preview.selected.delete(change.id);
        render();
      },
    );
    reject.setAttribute("aria-pressed", String(!selected));
    reject.setAttribute("aria-label", m.agent_reject_aria({ name: change.name }));
    reject.disabled = locked;
    choices.append(accept, reject);
    row.append(box, main, choices);
    return row;
  };

  const renderPreview = (bubble: HTMLElement, message: ChatMessage, preview: AgentPreview): void => {
    if (preview.state === "discarded") {
      const meta = el("div", "flex items-center justify-between gap-2.5 mt-1.25 text-xs text-muted");
      meta.append(el("span", "", m.agent_preview_discarded()));
      bubble.append(meta);
      return;
    }
    bubble.classList.add("has-diff");
    const diff = el(
      "div",
      `mt-1.5 border border-base-300 rounded-lg bg-base-100 flex flex-col overflow-hidden msg-diff${preview.state === "applied" ? " applied" : ""}`,
    );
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
    const actions = el("div", "flex items-center gap-1.5 mt-1.5 [&_.hint]:flex-1 [&_.hint]:text-right");
    actions.append(apply, discard, el("span", "hint flex-1 min-w-0 truncate text-xs text-muted", m.agent_preview_note()));
    bubble.append(actions);
  };

  const render = (): void => {
    container.replaceChildren(
      ...messages.map((message) => {
        const bubble = el(
          "div",
          `msg text-base leading-[1.45] py-1.75 px-2.5 rounded-lg max-w-[92%] [&.user]:self-end [&.user]:bg-base-content [&.user]:text-inverse [&.agent]:self-start [&.agent]:bg-base-200 [&.agent]:wrap-anywhere [&_p]:mt-0 [&_p]:mb-1.5 [&_p]:mx-0 [&_ul]:mt-0 [&_ul]:mb-1.5 [&_ul]:mx-0 [&_ol]:mt-0 [&_ol]:mb-1.5 [&_ol]:mx-0 [&_pre]:mt-0 [&_pre]:mb-1.5 [&_pre]:mx-0 [&_ul]:pl-4.5 [&_ol]:pl-4.5 [&_pre]:overflow-auto [&_pre]:text-xs [&.agent]:[&.has-diff]:w-[94%] [&.agent]:[&.has-diff]:max-w-[94%] [&_.agent-tags]:mb-1.25 ${message.role}`,
          message.thread ? "" : message.text,
        );
        if (message.thread) {
          bubble.innerHTML = renderMarkdown(message.text);
          const meta = el("div", "flex items-center justify-between gap-2.5 mt-1.25 text-xs text-muted");
          meta.append(
            el(
              "span",
              message.thread.isWorking
                ? "agent-working before:inline-block before:size-1.75 before:mr-1.5 before:rounded-full before:bg-primary before:animate-loading"
                : "",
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
          const tags = el("div", "agent-tags flex flex-wrap gap-1 max-h-19 overflow-auto");
          tags.append(...message.tags.map((tag, index) => chip(tag, index + 1)));
          bubble.prepend(tags);
        }
        if (message.preview) renderPreview(bubble, message, message.preview);
        if (message.status) {
          const meta = el("div", "flex items-center justify-between gap-2.5 mt-1.25 text-xs text-muted");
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
