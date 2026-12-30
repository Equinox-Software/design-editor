// Comments on the canvas: the pins, the panel and the field for a new one.

import { newCommentId, OWN_AUTHOR } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import { renderMarkdown } from "../../exchange/documents/markdown.ts";
import { renderMermaid } from "../../exchange/diagrams/mermaid.ts";
import { renderComments } from "../../features/comments/comments.ts";
import { $, isShown } from "../base/page.ts";

/** Fills the comments panel while it is open. */
export function createCommentsPanel(editor: Editor, viewport: HTMLElement, overlay: HTMLElement): () => void {
  const commentsPanel = $("#comments-panel");
  const commentComposer = $<HTMLFormElement>("#comment-composer");
  const commentText = $<HTMLTextAreaElement>("#comment-text");
  const commentPreview = $("#comment-preview");
  const commentsToggle = $<HTMLButtonElement>("#comments-toggle");
  const reviewCommentsButton = $<HTMLButtonElement>("#review-comments");
  let pendingComment: { x: number; y: number } | null = null;

  /** Opens or closes the comments panel; pins follow it. */
  function setCommentsOpen(open: boolean): void {
    commentsPanel.classList.toggle("hidden", !open);
    commentsToggle.classList.toggle("active", open);
    commentsToggle.setAttribute("aria-expanded", String(open));
    reviewCommentsButton.classList.toggle("active", open);
    reviewCommentsButton.setAttribute("aria-pressed", String(open));
    if (open) editor.showComments = true;
    editor.emit();
  }

  /** Live Markdown + mermaid preview under the composer. */
  function updateCommentPreview(): void {
    const text = commentText.value;
    if (text.trim() === "") {
      commentPreview.replaceChildren();
      commentPreview.classList.add("hidden");
      return;
    }
    commentPreview.innerHTML = renderMarkdown(text, { mermaid: renderMermaid });
    commentPreview.classList.remove("hidden");
  }

  window.addEventListener("editor:comment-request", (event) => {
    const detail = (event as CustomEvent<{ worldX: number; worldY: number; screenX: number; screenY: number }>).detail;
    pendingComment = { x: detail.worldX, y: detail.worldY };
    commentComposer.classList.remove("hidden");
    commentComposer.style.left = `${Math.min(Math.max(12, detail.screenX + 14), viewport.clientWidth - 320)}px`;
    commentComposer.style.top = `${Math.min(Math.max(12, detail.screenY + 14), viewport.clientHeight - 170)}px`;
    // Focus after the click finishes, or the canvas steals it back.
    window.setTimeout(() => commentText.focus(), 0);
  });

  commentText.addEventListener("input", updateCommentPreview);

  commentComposer.addEventListener("submit", (event) => {
    event.preventDefault();
    const text = commentText.value.trim();
    if (!text || !pendingComment) return;
    const pin = { id: newCommentId(), x: pendingComment.x, y: pendingComment.y, text, resolved: false, author: OWN_AUTHOR };
    editor.update((doc) => {
      (doc.comments ??= []).push(pin);
    });
    commentText.value = "";
    updateCommentPreview();
    pendingComment = null;
    commentComposer.classList.add("hidden");
    editor.tool = "select";
    setCommentsOpen(true);
  });
  $<HTMLButtonElement>("#comment-cancel").addEventListener("click", () => {
    pendingComment = null;
    commentComposer.classList.add("hidden");
  });
  commentsPanel.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    setCommentsOpen(false);
    commentsToggle.focus();
  });
  const toggle = (): void => setCommentsOpen(!isShown(commentsPanel));
  commentsToggle.addEventListener("click", toggle);
  commentsToggle.setAttribute("aria-expanded", "false");
  reviewCommentsButton.addEventListener("click", toggle);

  // A pin jumps to its comment in the panel.
  overlay.addEventListener("click", (event) => {
    const pin = (event.target as HTMLElement).closest<HTMLElement>(".comment-pin");
    if (!pin) return;
    if (commentsPanel.classList.contains("hidden")) setCommentsOpen(true);
    const item = pin.dataset.commentId ? commentsPanel.querySelector<HTMLElement>(`[data-comment-id="${CSS.escape(pin.dataset.commentId)}"]`) : null;
    if (!item) return;
    item.scrollIntoView({ block: "nearest" });
    item.classList.add("flash");
    window.setTimeout(() => item.classList.remove("flash"), 1200);
  });

  return () => {
    if (isShown(commentsPanel)) renderComments(editor, commentsPanel);
  };
}
