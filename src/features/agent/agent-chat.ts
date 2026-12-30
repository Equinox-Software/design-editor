// The chat of the agent panel, with the changes an agent suggests.

import type { ThreadInfo } from "../../api/agents.ts";
import { THREAD_APPS } from "./agent-kinds.ts";
import { findNode } from "../../core/design/tree.ts";
import type { Editor } from "../../core/editing/state.ts";
import { renderMarkdown } from "../../exchange/documents/markdown.ts";
import { m } from "../../paraglide/messages.js";
import type { Toast } from "../../ui/alert.ts";
import { CHIP, CHIP_NAME } from "../../ui/classes.ts";
import { button, el } from "../../ui/dom.ts";
import { showGlyph } from "../../ui/glyphs.ts";
import { type AppliedChange, applySuggestion, type Suggestion } from "./suggestion.ts";
import { suggestionView } from "./suggestion-view.ts";

export interface TagLabel {
  id: string;
  name: string;
}

export interface ChatMessage {
  role: "user" | "agent";
  text: string;
  tags?: TagLabel[];
  status?: "review" | "resolved";
  suggestion?: Suggestion;
  /** The thread this message is about. */
  thread?: ThreadInfo;
}

export interface AgentChat {
  add(message: ChatMessage): void;
  /** Shows what changed in the messages. */
  render(): void;
  /** A tagged layer, to jump to. */
  chip(tag: TagLabel, number: number): HTMLElement;
}

interface AgentChatHost {
  toast: Toast;
  jump(id: string): void;
  /** Suggested changes were applied. */
  applied(change: AppliedChange): void;
}

const MESSAGE = "msg text-base leading-[1.45] py-1.75 px-2.5 rounded-lg";
const ROLES: Record<ChatMessage["role"], string> = {
  user: "user self-end bg-base-content text-inverse",
  agent: "agent self-start bg-base-200 wrap-anywhere",
};
const MARKDOWN =
  "[&_p]:mt-0 [&_p]:mb-1.5 [&_p]:mx-0 [&_ul]:mt-0 [&_ul]:mb-1.5 [&_ul]:mx-0 [&_ol]:mt-0 [&_ol]:mb-1.5 [&_ol]:mx-0 [&_pre]:mt-0 [&_pre]:mb-1.5 [&_pre]:mx-0 [&_ul]:pl-4.5 [&_ol]:pl-4.5 [&_pre]:overflow-auto [&_pre]:text-xs";
const FOOT = "flex items-center justify-between gap-2.5 mt-1.25 text-xs text-muted";
const WORKING = "agent-working before:inline-block before:size-1.75 before:mr-1.5 before:rounded-full before:bg-primary before:animate-loading";

function threadFoot({ kind, isWorking, isWaiting, link }: ThreadInfo): HTMLElement {
  const foot = el("div", FOOT);
  const status = isWorking ? m.agent_working_status() : isWaiting ? m.agent_waiting_status() : m.agent_done_status();
  foot.append(el("span", isWorking ? WORKING : "", status));
  if (link) {
    const open = el("a", "btn btn-link btn-xs");
    showGlyph(open, "open", THREAD_APPS[kind].open());
    Object.assign(open, { href: link, target: "_blank", rel: "noreferrer" });
    foot.append(open);
  }
  return foot;
}

function reviewFoot(status: NonNullable<ChatMessage["status"]>, change: (status: ChatMessage["status"]) => void): HTMLElement {
  const isOpen = status === "review";
  const foot = el("div", FOOT);
  foot.append(
    el("span", "", isOpen ? m.agent_preview_to_review() : m.agent_preview_resolved()),
    button("", isOpen ? m.agent_preview_resolve() : m.agent_preview_done(), () => change(isOpen ? "resolved" : "review")),
  );
  return foot;
}

const discardedFoot = (): HTMLElement => {
  const foot = el("div", FOOT);
  foot.append(el("span", "", m.agent_preview_discarded()));
  return foot;
};

export function createAgentChat(editor: Editor, container: HTMLElement, host: AgentChatHost): AgentChat {
  const messages: ChatMessage[] = [];

  const chip = (tag: TagLabel, number: number): HTMLElement => {
    const go = button(CHIP_NAME, `@${number} ${tag.name}`, () =>
      findNode(editor.doc.root, tag.id) ? host.jump(tag.id) : host.toast(m.agent_layer_gone(), "warning"),
    );
    go.title = tag.name;
    const node = el("span", CHIP);
    node.append(go);
    return node;
  };

  const apply = (message: ChatMessage, suggestion: Suggestion): void => {
    const { applied, skipped, change } = applySuggestion(editor, suggestion);
    if (!change) return host.toast(skipped > 0 ? m.agent_preview_no_longer_fit() : m.agent_preview_nothing_to_apply(), "warning");
    message.status = "review";
    host.applied(change);
    render();
    const changes = m.count_changes({ count: applied });
    if (skipped > 0) host.toast(m.agent_preview_applied_skipped({ changes, count: skipped }), "warning");
    else host.toast(m.agent_preview_applied_undo({ changes }), "success");
  };

  const tagRow = (tags: TagLabel[]): HTMLElement => {
    const row = el("div", "flex flex-wrap gap-1 max-h-19 mb-1.25 overflow-auto");
    row.append(...tags.map((tag, index) => chip(tag, index + 1)));
    return row;
  };

  const bubble = (message: ChatMessage): HTMLElement => {
    const { role, text, tags, thread, suggestion, status } = message;
    const isShowingChanges = suggestion !== undefined && suggestion.state !== "discarded";
    const width = isShowingChanges ? "w-[94%] max-w-[94%]" : "max-w-[92%]";
    const node = el("div", `${MESSAGE} ${MARKDOWN} ${width} ${ROLES[role]}`, thread ? "" : text);
    if (thread) {
      node.innerHTML = renderMarkdown(text);
      node.append(threadFoot(thread));
    }
    if (tags?.length) node.prepend(tagRow(tags));
    if (isShowingChanges) node.append(...suggestionView(suggestion, { changed: render, apply: () => apply(message, suggestion) }));
    else if (suggestion) node.append(discardedFoot());
    if (status) {
      node.append(
        reviewFoot(status, (next) => {
          message.status = next;
          render();
        }),
      );
    }
    return node;
  };

  const render = (): void => {
    container.replaceChildren(...messages.map(bubble));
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
