// The comments of a design by the screen they are about.

import type { Comment, DesignDoc, DesignNode } from "../../core/design/model.ts";

export interface ReportNote {
  /** The number its pin has on the canvas. */
  number: number;
  author: string;
  /** Markdown. */
  text: string;
  isResolved: boolean;
}

/** Pins may hang over the edge of the screen they are about. */
const PIN_MARGIN = 24;

/** The screen a comment is about: the one it is on, else the nearest one it hangs over the edge of. */
function frameOfComment(frames: DesignNode[], { x, y }: Comment): DesignNode | null {
  let nearest: DesignNode | null = null;
  let best = PIN_MARGIN;
  for (const frame of frames) {
    const dx = Math.max(frame.x - x, 0, x - (frame.x + frame.w));
    const dy = Math.max(frame.y - y, 0, y - (frame.y + frame.h));
    const distance = Math.hypot(dx, dy);
    if (distance === 0) return frame;
    if (distance <= best) [nearest, best] = [frame, distance];
  }
  return nearest;
}

/** A comment with where its pin is on the canvas. */
export interface PinnedNote extends ReportNote {
  x: number;
  y: number;
}

/** The comments by the frame they are about; those beside all frames are under null. */
export function notesByFrame(doc: DesignDoc, frames: DesignNode[], which: "all" | "open" | "none"): Map<string | null, PinnedNote[]> {
  if (which === "none") return new Map();
  const shown = (doc.comments ?? []).map((comment, index) => ({ comment, number: index + 1 })).filter(({ comment }) => which === "all" || !comment.resolved);
  const notes = Map.groupBy(shown, ({ comment }) => frameOfComment(frames, comment)?.id ?? null);
  return new Map(
    Array.from(notes, ([frameId, list]) => [
      frameId,
      list.map(({ comment: { author, text, resolved, x, y }, number }) => ({ number, author, text, isResolved: resolved, x, y })),
    ]),
  );
}
