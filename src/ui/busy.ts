// A pulsing bar at the top of the window while something loads that has no place of its own to say so.

import { el } from "./dom.ts";
import { m } from "../paraglide/messages.js";

/** Work that is done sooner shows nothing, so the bar does not flicker. */
const SHOWN_AFTER = 150;

let running = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let bar: HTMLElement | null = null;

function show(): void {
  bar = el("div", "busy-bar fixed top-0 bottom-auto inset-x-0 z-1000 h-0.75 bg-primary pointer-events-none animate-loading");
  bar.setAttribute("role", "progressbar");
  bar.setAttribute("aria-label", m.ui_loading());
  document.body.append(bar);
}

export async function whileBusy<T>(work: Promise<T>): Promise<T> {
  running += 1;
  if (running === 1) timer = setTimeout(show, SHOWN_AFTER);
  try {
    return await work;
  } finally {
    running -= 1;
    if (running === 0) {
      clearTimeout(timer);
      bar?.remove();
      bar = null;
    }
  }
}
