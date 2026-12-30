// On narrow screens the panels beside the canvas slide in as drawers.

import { $ } from "../base/page.ts";

/** Wires the buttons of the drawers; the result puts them away. */
export function createDrawers(viewport: HTMLElement): () => void {
  const drawers = [
    { panel: $("#left-panel"), button: $<HTMLButtonElement>("#layers-toggle") },
    { panel: $("#inspector"), button: $<HTMLButtonElement>("#inspector-toggle") },
  ];

  const show = (open: HTMLElement | null): void => {
    for (const { panel, button } of drawers) {
      panel.classList.toggle("drawer-open", panel === open);
      button.classList.toggle("active", panel === open);
    }
  };

  for (const { panel, button } of drawers) {
    button.addEventListener("click", () => show(panel.classList.contains("drawer-open") ? null : panel));
  }
  // A tap on the canvas puts the drawers away, like a real modal would.
  viewport.addEventListener("pointerdown", () => show(null));

  return () => show(null);
}
