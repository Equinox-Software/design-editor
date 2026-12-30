// Numbered marks on the design, and the box people drag over it.

import { type Comment, OWN_AUTHOR } from "../../core/design/model.ts";
import type { LayoutEntry } from "../../core/geometry/layout.ts";
import { m } from "../../paraglide/messages.js";
import { el } from "../../ui/dom.ts";
import type { RenderOptions } from "../render-options.ts";
import { type OverlayPainter, place, placeBox, setData, setText, setTitle } from "./painter.ts";

type Layout = Map<string, LayoutEntry>;

/** Layers tagged for the agent. */
export function drawTags(painter: OverlayPainter, { tags = [] }: RenderOptions, layout: Layout): void {
  tags.forEach((id, index) => {
    const entry = layout.get(id);
    if (!entry) return;
    const box = painter.box(`tag:${id}`, entry, "tag-box absolute outline-[1.5px] outline-dashed outline-primary outline-offset-2");
    const label =
      box.firstElementChild ??
      box.appendChild(el("span", "absolute -top-2.5 -right-2 py-px px-1.25 rounded-lg bg-primary text-white text-xs font-[650] leading-[1.4]"));
    setText(label, `@${index + 1}`);
  });
}

/** Where the keyboard focus goes, in tab order. */
export function drawFocusRings(painter: OverlayPainter, { focusRings = [] }: RenderOptions, layout: Layout): void {
  for (const { id, index, role } of focusRings) {
    const entry = layout.get(id);
    if (!entry) continue;
    const ring = painter.box(
      `focus:${id}`,
      entry,
      `focus-ring absolute pointer-events-none border-2 border-solid border-primary rounded-lg bg-primary/10 ring-2 ring-primary/26 [&.field]:border-brand-sun [&.field]:bg-brand-sun/12 [&.link]:border-dashed ${role}`,
    );
    setData(ring, "focusIndex", String(index));
    const badge = painter.element(
      `focus-label:${id}`,
      `focus-order absolute grid place-items-center min-w-4.5 h-4.5 py-0 px-1 rounded-xl bg-primary text-primary-content font-mono text-xs font-bold leading-none pointer-events-none shadow-pin [&.field]:bg-brand-sun [&.field]:text-brand-ink [&.link]:bg-base-100 [&.link]:text-primary [&.link]:ring [&.link]:shadow-[0_0_0_1px_var(--accent),var(--shadow-pin)] ${role}`,
    );
    setText(badge, String(index));
    const at = painter.at(entry.x, entry.y);
    place(badge, at.x - 8, at.y - 8);
  }
}

export function drawMarquee(painter: OverlayPainter, { marquee }: RenderOptions): void {
  if (marquee) placeBox(painter.element("marquee", "marquee absolute bg-primary/8 border border-primary"), marquee);
}

function drawComment(painter: OverlayPainter, comment: Comment, number: number): void {
  const pin = painter.element(
    `comment:${comment.id}`,
    "comment-pin absolute grid place-items-center size-5.5 rounded-[50%_50%_50%_var(--radius-sm)] bg-pin border-2 border-pin-ring shadow-pin -translate-x-1 -translate-y-4.5 cursor-pointer pointer-events-auto p-0 text-[color:#1b1b1a] text-xs font-bold leading-none select-none",
    "button",
  );
  if (pin.type !== "button") pin.type = "button";
  const at = painter.at(comment.x, comment.y);
  place(pin, at.x, at.y);
  setText(pin, String(number));
  setData(pin, "commentId", comment.id);
  const isOwn = comment.author === OWN_AUTHOR;
  setTitle(pin, `${isOwn ? m.canvas_comment_you() : comment.author}: ${comment.text}`);
  const label = isOwn ? m.canvas_comment_own({ number }) : m.canvas_comment_by({ number, author: comment.author });
  if (pin.getAttribute("aria-label") !== label) pin.setAttribute("aria-label", label);
}

export function drawComments(painter: OverlayPainter, { showComments, comments }: RenderOptions): void {
  if (!showComments) return;
  comments.forEach((comment, index) => {
    if (!comment.resolved) drawComment(painter, comment, index + 1);
  });
}
