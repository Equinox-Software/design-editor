// F6 moves the keyboard from one part of the window to the next.

import { $ } from "./page.ts";

const FOCUSABLE = "button, input, select, textarea, a[href], summary, [tabindex]";
const COVERS = "dialog[open], .wizard-backdrop:not(.hidden), #preview:not(.hidden)";

const isUsable = (element: HTMLElement): boolean => element.checkVisibility({ visibilityProperty: true });

function focusIn(region: HTMLElement): boolean {
  if (region.tabIndex === 0) {
    region.focus();
    return true;
  }
  const first = [...region.querySelectorAll<HTMLElement>(FOCUSABLE)].find(
    (element) => element.tabIndex >= 0 && !element.matches(":disabled") && isUsable(element),
  );
  first?.focus();
  return first !== undefined;
}

export function attachRegions(): void {
  const regions = (): HTMLElement[] =>
    [
      $("#topbar"),
      $("#projects-panel"),
      $("#left-panel"),
      $("#viewport"),
      ...document.querySelectorAll<HTMLElement>(".view-panel"),
      $("#toolbar"),
      $("#inspector"),
      $("#agent-panel"),
    ].filter((region) => isUsable(region));

  window.addEventListener("keydown", (event) => {
    if (event.key !== "F6" || event.ctrlKey || event.metaKey || event.altKey || document.querySelector(COVERS)) return;
    event.preventDefault();
    const all = regions();
    const step = event.shiftKey ? -1 : 1;
    const at = all.findIndex((region) => region.contains(document.activeElement));
    let next = at === -1 && step === -1 ? 0 : at;
    for (const _ of all) {
      next = (next + step + all.length) % all.length;
      if (focusIn(all[next])) return;
    }
  });
}
