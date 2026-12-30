// Tells whether a benchmark scenario does something, without looking at the time it takes.

import type { Window } from "happy-dom";

export interface Fixture {
  /** The timed function. Without elements in `shown` it returns what it worked out, or an element it filled. */
  run: () => unknown;
  /** The elements it draws in. */
  shown?: HTMLElement[];
}

const RUNS = 3;
type Change = Parameters<InstanceType<Window["MutationObserver"]>["observe"]>[1];

/** Elements that come or go; a panel may still mark something in what it keeps. */
export const REBUILT: Change = { childList: true, subtree: true };
const CHANGED: Change = { ...REBUILT, attributes: true, characterData: true };

/** Whether each of a few runs changes the page, or has another result than the run before. */
export function doesWork({ run, shown = [] }: Fixture, { MutationObserver, HTMLElement }: Window, change = CHANGED): boolean {
  const observer = new MutationObserver(() => {});
  for (const element of shown) observer.observe(element as never, change);
  try {
    let before = run();
    observer.takeRecords();
    for (let index = 0; index < RUNS; index += 1) {
      const result = run();
      const isDrawn = observer.takeRecords().length > 0;
      const isNew = result instanceof HTMLElement ? result !== before && result.childNodes.length > 0 : !Bun.deepEquals(result, before);
      if (!isDrawn && !isNew) return false;
      before = result;
    }
    return true;
  } finally {
    observer.disconnect();
  }
}
