// On a phone the panels beside the canvas are sheets at the bottom of the window.
// One bar on top of the open sheet closes it: with its button, or with a swipe down.

import { m } from "../base/i18n.ts";
import { $ } from "../base/page.ts";

interface Sheet {
  panel: HTMLElement;
  isOpen(): boolean;
  close(): void;
}

const SWIPE_DISTANCE = 60;
const SWIPE_SPEED = 0.4;

export function createSheets(): void {
  const isNarrow = window.matchMedia("(max-width: 720px)");
  const bar = $("#sheet-bar");
  const closeButton = $<HTMLButtonElement>("#sheet-close");

  /** A click on the button that opened a panel closes it again. */
  const sheet = (panel: string, button: string, openClass?: string): Sheet => ({
    panel: $(panel),
    isOpen: () => (openClass ? $(panel).classList.contains(openClass) : !$(panel).classList.contains("hidden")),
    close: () => $(button).click(),
  });
  const sheets = [
    sheet("#left-panel", "#layers-toggle", "drawer-open"),
    sheet("#inspector", "#inspector-toggle", "drawer-open"),
    sheet("#agent-panel", "#agent-toggle"),
    sheet("#comments-panel", "#comments-toggle"),
    sheet("#history-panel", "#history-open"),
    sheet("#projects-panel", "#projects-toggle"),
    sheet("#theme-panel", "#theme-toggle"),
    sheet("#find-panel", "#find-close"),
  ];
  let shown: Sheet | null = null;

  const update = (): void => {
    const open = isNarrow.matches ? sheets.filter((entry) => entry.isOpen()) : [];
    const newest = open.find((entry) => entry !== shown) ?? open[0] ?? null;
    if (newest !== shown) {
      shown?.panel.style.removeProperty("translate");
      bar.style.removeProperty("translate");
    }
    shown = newest;
    bar.classList.toggle("hidden", !newest);
    for (const entry of open) if (entry !== newest) entry.close();
  };
  const observer = new MutationObserver(update);
  for (const { panel } of sheets) observer.observe(panel, { attributes: true, attributeFilter: ["class"] });
  isNarrow.addEventListener("change", update);
  // Another view would open behind the sheet.
  const stage = $("#stage");
  new MutationObserver(([{ oldValue }]) => {
    if (oldValue !== stage.dataset.view) shown?.close();
  }).observe(stage, { attributes: true, attributeFilter: ["data-view"], attributeOldValue: true });
  update();

  closeButton.setAttribute("aria-label", m.close());
  closeButton.addEventListener("click", () => shown?.close());

  let start: { y: number; time: number } | null = null;
  const pull = (distance: number): void => {
    for (const element of [bar, shown?.panel]) {
      if (distance > 0) element?.style.setProperty("translate", `0 ${distance}px`);
      else element?.style.removeProperty("translate");
    }
  };
  bar.addEventListener("pointerdown", (event) => {
    if ((event.target as HTMLElement).closest("button")) return;
    start = { y: event.clientY, time: event.timeStamp };
    bar.setPointerCapture(event.pointerId);
    bar.classList.add("pulled");
  });
  bar.addEventListener("pointermove", (event) => {
    if (start) pull(event.clientY - start.y);
  });
  const release = (event: PointerEvent): void => {
    if (!start) return;
    const distance = event.clientY - start.y;
    const speed = distance / Math.max(1, event.timeStamp - start.time);
    start = null;
    bar.classList.remove("pulled");
    pull(0);
    if (event.type === "pointerup" && (distance > SWIPE_DISTANCE || (distance > 10 && speed > SWIPE_SPEED))) shown?.close();
  };
  bar.addEventListener("pointerup", release);
  bar.addEventListener("pointercancel", release);
}
