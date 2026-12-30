// Measuring a page as if its window showed all of it.

import { MAX_HEIGHT } from "./limits.ts";

/** The element that scrolls in place of the window: it fills most of it. */
function findScroller(win: Window): Element | undefined {
  const { clientWidth, clientHeight } = win.document.documentElement;
  return [...win.document.body.querySelectorAll("*")].find(
    (element) =>
      element.scrollHeight > element.clientHeight + 1 &&
      element.clientHeight > clientHeight / 2 &&
      element.clientWidth > clientWidth / 2 &&
      /auto|scroll/.test(win.getComputedStyle(element).overflowY),
  );
}

/** Gives the frame of a page the height its content needs while `measure` runs, for an app that scrolls a part of itself and not its window. */
export function withWholePage<T>(win: Window, measure: () => T): T {
  const frame = win.frameElement as HTMLElement | null;
  const root = win.document.documentElement;
  if (!frame || root.scrollHeight > root.clientHeight) return measure();
  const scroller = findScroller(win);
  if (!scroller) return measure();
  const { scrollTop, scrollLeft } = scroller;
  const { height } = frame.style;
  frame.style.height = `${Math.min(MAX_HEIGHT, root.clientHeight + scroller.scrollHeight - scroller.clientHeight)}px`;
  try {
    return measure();
  } finally {
    frame.style.height = height;
    scroller.scrollTo({ top: scrollTop, left: scrollLeft, behavior: "instant" });
  }
}
