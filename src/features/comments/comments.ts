// The comments of the design.

import { newCommentId, OWN_AUTHOR } from "../../core/design/model.ts";
import { m } from "../../paraglide/messages.js";
import type { Editor } from "../../core/editing/state.ts";
import { renderMarkdown } from "../../exchange/documents/markdown.ts";
import { renderMermaid } from "../../exchange/diagrams/mermaid.ts";
import { el } from "../../ui/dom.ts";
import { stale, staleContent } from "../../ui/stale.ts";
import { glyphButton, showGlyph } from "../../ui/glyphs.ts";

const commentFilters = new WeakMap<HTMLElement, "all" | "open" | "resolved">();

export function renderComments(editor: Editor, container: HTMLElement): void {
  const filter = commentFilters.get(container) ?? "all";
  if (!stale(container, `${editor.docRevision}:${filter}`, editor)) return;
  const comments = editor.comments;
  if (!staleContent(container, JSON.stringify([editor.readOnly, filter, comments]), editor)) return;
  container.replaceChildren();
  const head = el(
    "div",
    "sticky -top-1.5 z-1 flex items-center justify-between py-1.5 px-2 bg-base-100 text-muted text-xs font-semibold tracking-[0.02em] [&>span]:first:text-base-content [&>span]:first:font-display [&>span]:first:text-lg [&>span]:first:font-bold [&>span]:first:tracking-[-0.015em]",
  );
  const title = el("span");
  title.textContent = comments.length > 0 ? m.comments_count({ count: comments.length }) : m.comments();
  head.appendChild(title);
  const filters = el("div", "flex gap-0.75");
  filters.setAttribute("role", "group");
  filters.setAttribute("aria-label", m.comments_filter_label());
  const filterOptions: Array<["all" | "open" | "resolved", string]> = [
    ["all", m.comments_filter_all()],
    ["open", m.comments_filter_open()],
    ["resolved", m.comments_filter_resolved()],
  ];
  for (const [id, label] of filterOptions) {
    const button = el(
      "button",
      `bg-transparent text-muted rounded-sm py-0.5 px-1.25 text-xs hover:bg-base-200 hover:text-base-content [&.active]:bg-primary-soft [&.active]:text-primary comment-filter${filter === id ? " active" : ""}`,
      label,
    );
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
    const empty = el("div", "empty-note pt-0.5 pb-1.5 px-1.5 text-muted text-sm leading-[1.5]");
    empty.textContent = editor.readOnly ? m.comments_empty_readonly() : m.comments_empty();
    container.appendChild(empty);
    return;
  }

  const shown = comments.filter((pin) => filter === "all" || (filter === "resolved" ? pin.resolved : !pin.resolved));
  if (shown.length === 0) {
    const empty = el("div", "empty-note pt-0.5 pb-1.5 px-1.5 text-muted text-sm leading-[1.5]");
    empty.textContent = filter === "open" ? m.comments_empty_open() : m.comments_empty_resolved();
    container.appendChild(empty);
    return;
  }

  comments.forEach((pin, index) => {
    if (!shown.includes(pin)) return;
    const item = el(
      "div",
      `p-2 rounded-lg text-base [.comment-item+&]:border-t [.comment-item+&]:border-t-base-300 [&.resolved]:opacity-50 [&.flash]:bg-primary-soft comment-item${pin.resolved ? " resolved" : ""}`,
    );
    item.dataset.commentId = pin.id;
    const meta = el("div", "comment-meta flex justify-between text-muted text-xs mb-0.75");
    const author = el("span");
    author.textContent = `#${index + 1} · ${pin.author === OWN_AUTHOR ? m.comments_you() : pin.author}`;
    const pos = el("span");
    pos.textContent = `${Math.round(pin.x)}, ${Math.round(pin.y)}`;
    meta.append(author, pos);

    const body = el("div", "comment-body");
    // The Markdown renderer escapes all text and builds diagrams from
    // escaped labels, so this HTML is generated, never user markup.
    body.innerHTML = renderMarkdown(pin.text, { mermaid: renderMermaid });
    item.append(meta, body);

    if (pin.replies && pin.replies.length > 0) {
      const thread = el("div", "flex flex-col gap-1.25 mt-1.75 mb-0.5 mr-0 ml-2.5 pl-2 border-l-2 border-l-base-300");
      for (const reply of pin.replies) {
        const row = el("div", "comment-reply relative text-sm leading-[1.45]");
        const replyMeta = el("div", "text-muted text-xs font-semibold mb-px");
        replyMeta.textContent = reply.author;
        const replyBody = el("div", "[&>*]:first:mt-0 [&>*]:last:mb-0 [&_p]:my-0.75 [&_p]:mx-0");
        replyBody.innerHTML = renderMarkdown(reply.text, { mermaid: renderMermaid });
        row.append(replyMeta, replyBody);
        if (!editor.readOnly) {
          const removeReply = el("button", "bg-transparent text-muted text-xs p-0 hover:text-error", m.comments_delete());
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

    const actions = el("div", "flex gap-2.5");
    const resolveLabel = pin.resolved ? m.comments_reopen() : m.comments_resolve();
    const resolve = glyphButton("btn btn-link btn-xs comment-resolve", pin.resolved ? "restore" : "check", resolveLabel, resolveLabel, () => {
      editor.update((doc) => {
        const target = doc.comments?.find((comment) => comment.id === pin.id);
        if (target) target.resolved = !target.resolved;
      });
    });
    const remove = glyphButton(
      "btn btn-link btn-error btn-xs comment-delete [.git-setup_.dialog-foot_&]:mr-auto ml-auto",
      "trash",
      m.comments_delete(),
      m.comments_delete(),
      () => {
        editor.update((doc) => {
          if (!doc.comments) return;
          const at = doc.comments.findIndex((comment) => comment.id === pin.id);
          if (at >= 0) doc.comments.splice(at, 1);
        });
      },
    );
    actions.append(resolve, remove);
    item.appendChild(actions);

    const replyForm = el("form", "comment-reply-form flex gap-1.25 mt-1.5");
    const input = el("textarea", "textarea textarea-xs flex-1");
    input.rows = 2;
    input.placeholder = m.comments_reply_placeholder();
    input.setAttribute("aria-label", m.comments_reply_aria({ number: index + 1 }));
    const send = el("button", "btn btn-outline btn-xs");
    showGlyph(send, "send", m.comments_reply());
    send.type = "submit";
    replyForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const text = input.value.trim();
      if (!text) return;
      editor.update((doc) => {
        const target = doc.comments?.find((comment) => comment.id === pin.id);
        if (!target) return;
        (target.replies ??= []).push({ id: newCommentId(), text, author: OWN_AUTHOR });
      }, m.comments_reply_label());
      input.value = "";
    });
    replyForm.append(input, send);
    item.appendChild(replyForm);
    container.appendChild(item);
  });
}
