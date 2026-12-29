// The comments of the design.

import { newCommentId } from "../../core/model.ts";
import { m } from "../../paraglide/messages.js";
import type { Editor } from "../../core/state.ts";
import { renderMarkdown } from "../../exchange/markdown.ts";
import { renderMermaid } from "../../exchange/mermaid.ts";
import { el } from "../../ui/dom.ts";
import { staleFor } from "../../ui/stale.ts";

const commentContent = new WeakMap<HTMLElement, { editor: Editor; key: string }>();
const commentFilters = new WeakMap<HTMLElement, "all" | "open" | "resolved">();

export function renderComments(editor: Editor, container: HTMLElement): void {
  const filter = commentFilters.get(container) ?? "all";
  if (!staleFor(container, editor, `${editor.docRevision}:${filter}`)) return;
  const comments = editor.comments;
  const contentKey = `${editor.readOnly ? 1 : 0}:${filter}:${JSON.stringify(comments)}`;
  const previous = commentContent.get(container);
  if (previous?.editor === editor && previous.key === contentKey) return;
  commentContent.set(container, { editor, key: contentKey });
  container.replaceChildren();
  const head = el("div", "comments-head");
  const title = el("span");
  title.textContent = comments.length > 0 ? m.comments_count({ count: comments.length }) : m.comments();
  head.appendChild(title);
  const filters = el("div", "comments-filters");
  filters.setAttribute("role", "group");
  filters.setAttribute("aria-label", m.comments_filter_label());
  const filterOptions: Array<["all" | "open" | "resolved", string]> = [
    ["all", m.comments_filter_all()],
    ["open", m.comments_filter_open()],
    ["resolved", m.comments_filter_resolved()],
  ];
  for (const [id, label] of filterOptions) {
    const button = el("button", `comment-filter${filter === id ? " active" : ""}`, label);
    button.type = "button";
    button.dataset.filter = id;
    button.setAttribute("aria-pressed", String(filter === id));
    button.addEventListener("click", () => {
      commentFilters.set(container, id);
      renderComments(editor, container);
    });
    filters.appendChild(button);
  }
  head.appendChild(filters);
  container.appendChild(head);

  if (comments.length === 0) {
    const empty = el("div", "empty-note");
    empty.textContent = editor.readOnly ? m.comments_empty_readonly() : m.comments_empty();
    container.appendChild(empty);
    return;
  }

  const shown = comments.filter((pin) => filter === "all" || (filter === "resolved" ? pin.resolved : !pin.resolved));
  if (shown.length === 0) {
    const empty = el("div", "empty-note");
    empty.textContent = filter === "open" ? m.comments_empty_open() : m.comments_empty_resolved();
    container.appendChild(empty);
    return;
  }

  comments.forEach((pin, index) => {
    if (!shown.includes(pin)) return;
    const item = el("div", `comment-item${pin.resolved ? " resolved" : ""}`);
    item.dataset.commentId = pin.id;
    const meta = el("div", "comment-meta");
    const author = el("span");
    author.textContent = `#${index + 1} · ${pin.author}`;
    const pos = el("span");
    pos.textContent = `${Math.round(pin.x)}, ${Math.round(pin.y)}`;
    meta.append(author, pos);

    const body = el("div", "comment-body");
    // The Markdown renderer escapes all text and builds diagrams from
    // escaped labels, so this HTML is generated, never user markup.
    body.innerHTML = renderMarkdown(pin.text, { mermaid: renderMermaid });
    item.append(meta, body);

    if (pin.replies && pin.replies.length > 0) {
      const thread = el("div", "comment-replies");
      for (const reply of pin.replies) {
        const row = el("div", "comment-reply");
        const replyMeta = el("div", "comment-reply-meta");
        replyMeta.textContent = reply.author;
        const replyBody = el("div", "comment-reply-body");
        replyBody.innerHTML = renderMarkdown(reply.text, { mermaid: renderMermaid });
        row.append(replyMeta, replyBody);
        if (!editor.readOnly) {
          const removeReply = el("button", "comment-reply-delete", m.comments_delete());
          removeReply.type = "button";
          removeReply.title = m.comments_delete_reply();
          removeReply.addEventListener("click", () => {
            editor.update((doc) => {
              const target = doc.comments?.find((comment) => comment.id === pin.id);
              if (!target?.replies) return;
              target.replies = target.replies.filter((entry) => entry.id !== reply.id);
              if (target.replies.length === 0) delete target.replies;
            }, m.comments_deleted_reply());
          });
          row.appendChild(removeReply);
        }
        thread.appendChild(row);
      }
      item.appendChild(thread);
    }

    if (editor.readOnly) {
      container.appendChild(item);
      return;
    }

    const actions = el("div", "comment-actions");
    const resolve = el("button", "resolve-btn");
    resolve.type = "button";
    resolve.textContent = pin.resolved ? m.comments_reopen() : m.comments_resolve();
    resolve.addEventListener("click", () => {
      editor.update((doc) => {
        const target = doc.comments?.find((comment) => comment.id === pin.id);
        if (target) target.resolved = !target.resolved;
      });
    });
    const remove = el("button", "resolve-btn danger");
    remove.type = "button";
    remove.textContent = m.comments_delete();
    remove.addEventListener("click", () => {
      editor.update((doc) => {
        if (!doc.comments) return;
        const at = doc.comments.findIndex((comment) => comment.id === pin.id);
        if (at >= 0) doc.comments.splice(at, 1);
      });
    });
    actions.append(resolve, remove);
    item.appendChild(actions);

    const replyForm = el("form", "comment-reply-form");
    const input = el("textarea", "comment-reply-input") as HTMLTextAreaElement;
    input.rows = 2;
    input.placeholder = m.comments_reply_placeholder();
    input.setAttribute("aria-label", m.comments_reply_aria({ number: index + 1 }));
    const send = el("button", "ghost-btn small", m.comments_reply());
    send.type = "submit";
    replyForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const text = input.value.trim();
      if (!text) return;
      editor.update((doc) => {
        const target = doc.comments?.find((comment) => comment.id === pin.id);
        if (!target) return;
        (target.replies ??= []).push({ id: newCommentId(), text, author: "You" });
      }, m.comments_reply_label());
      input.value = "";
    });
    replyForm.append(input, send);
    item.appendChild(replyForm);
    container.appendChild(item);
  });
}
