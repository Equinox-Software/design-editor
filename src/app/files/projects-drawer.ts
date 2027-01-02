// The list of projects beside the canvas, in place of the layers.

import { $, isShown } from "../base/page.ts";

export interface ProjectsDrawer {
  open(): void;
  isOpen(): boolean;
}

export function createProjectsDrawer(stage: HTMLElement, opened: () => void): ProjectsDrawer {
  const panel = $("#projects-panel");
  const toggle = $<HTMLButtonElement>("#projects-toggle");

  const setOpen = (isOpen: boolean): void => {
    panel.classList.toggle("hidden", !isOpen);
    stage.classList.toggle("projects-open", isOpen);
    toggle.setAttribute("aria-expanded", String(isOpen));
    toggle.classList.toggle("active", isOpen);
    if (isOpen) opened();
  };
  const close = (): void => {
    setOpen(false);
    toggle.focus();
  };
  toggle.addEventListener("click", () => setOpen(!isShown(panel)));
  $<HTMLButtonElement>("#projects-close").addEventListener("click", close);
  panel.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    close();
  });

  return { open: () => setOpen(true), isOpen: () => isShown(panel) };
}
