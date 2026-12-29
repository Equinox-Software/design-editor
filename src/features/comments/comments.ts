// The comments of the design.

import type { Editor } from "../../core/state.ts";
import { renderMarkdown } from "../../exchange/markdown.ts";
import { renderMermaid } from "../../exchange/mermaid.ts";
import { el } from "../../ui/dom.ts";
import { staleFor } from "../../ui/stale.ts";

const commentContent = new WeakMap<HTMLElement, { editor: Editor; key: string }>();

export function renderComments(editor: Editor, container: HTMLElement): void {
  if (!staleFor(container, editor, String(editor.docRevision))) return;
  const comments = editor.comments;
  const contentKey = `${editor.readOnly ? 1 : 0}:${JSON.stringify(comments)}`;
  const previous = commentContent.get(container);
  if (previous?.editor === editor && previous.key === contentKey) return;
  commentContent.set(container, { editor, key: contentKey });
  container.replaceChildren();
  const head = el("div", "comments-head");
  const title = el("span");
  title.textContent = `Comments${comments.length > 0 ? ` · ${comments.length}` : ""}`;
  head.appendChild(title);
  container.appendChild(head);

  if (comments.length === 0) {
    const empty = el("div", "empty-note");
    empty.textContent = editor.readOnly ? "No comments on this design." : "No comments. Pick the comment tool (C) and click the canvas.";
    container.appendChild(empty);
    return;
  }

  comments.forEach((pin, index) => {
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

    const actions = el("div", "comment-actions");
    const resolve = el("button", "resolve-btn");
    resolve.type = "button";
    resolve.textContent = pin.resolved ? "Reopen" : "Resolve";
    resolve.addEventListener("click", () => {
      editor.update((doc) => {
        const target = doc.comments?.find((comment) => comment.id === pin.id);
        if (target) target.resolved = !target.resolved;
      });
    });
    const remove = el("button", "resolve-btn danger");
    remove.type = "button";
    remove.textContent = "Delete";
    remove.addEventListener("click", () => {
      editor.update((doc) => {
        if (!doc.comments) return;
        const at = doc.comments.findIndex((comment) => comment.id === pin.id);
        if (at >= 0) doc.comments.splice(at, 1);
      });
    });
    if (editor.readOnly) item.append(meta, body);
    else {
      actions.append(resolve, remove);
      item.append(meta, body, actions);
    }
    container.appendChild(item);
  });
}
