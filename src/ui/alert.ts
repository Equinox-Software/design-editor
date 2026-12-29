// Messages that say by their color and icon how serious they are.

import { glyph, glyphButton } from "./glyphs.ts";
import { removeAfterExit } from "./leave.ts";

export type Level = "error" | "warning" | "info" | "success";
/** Shows a message for a moment. */
export type Toast = (message: string, level?: Level) => void;

export const LEVELS: readonly Level[] = ["error", "warning", "info", "success"];
const NAMES: Record<Level, string> = { error: "Error", warning: "Warning", info: "Note", success: "Done" };

export function levelIcon(level: Level): Element {
  const icon = glyph(level);
  icon.classList.add("level-icon", `level-${level}`);
  icon.removeAttribute("aria-hidden");
  icon.setAttribute("role", "img");
  icon.setAttribute("aria-label", NAMES[level]);
  return icon;
}

/** Shows a text in an element: as a message of a level, pulsing while something is busy, else plain. */
export function say(element: HTMLElement, text: string, level: Level | "busy" | null = null): void {
  element.classList.remove("alert", "alert-soft", ...LEVELS.map((name) => `alert-${name}`));
  element.classList.toggle("loading", level === "busy" && text !== "");
  if (!level || level === "busy" || !text) {
    element.replaceChildren(text);
    return;
  }
  element.classList.add("alert", "alert-soft", `alert-${level}`);
  const words = document.createElement("span");
  words.className = "alert-text";
  words.textContent = text;
  element.replaceChildren(levelIcon(level), words);
}

/** A message that stays where it is put, with buttons after the text. */
export function alertBox(level: Level, text: string, ...actions: HTMLElement[]): HTMLElement {
  const box = document.createElement("div");
  say(box, text, level);
  if (level === "error") box.setAttribute("role", "alert");
  box.append(...actions);
  return box;
}

/** How long a toast stays, longer the more there is to do about it. */
const STAYS: Record<Level, number> = { success: 3500, info: 3500, warning: 6000, error: 10_000 };
const MOST_TOASTS = 3;

/** Stacks messages in `host`, above open dialogs too. */
export function createToaster(host: HTMLElement): Toast {
  const raise = (): void => {
    if (typeof host.showPopover !== "function") return;
    if (host.matches(":popover-open")) host.hidePopover();
    host.showPopover();
  };
  return (message, level = "info") => {
    for (const shown of host.querySelectorAll(".alert")) if (shown.querySelector(".alert-text")?.textContent === message) shown.remove();
    let timer = 0;
    const close = (): void => {
      window.clearTimeout(timer);
      box.classList.add("leaving");
      removeAfterExit(box);
    };
    const wait = (): void => {
      window.clearTimeout(timer);
      timer = window.setTimeout(close, STAYS[level]);
    };
    const box = alertBox(level, message, glyphButton("btn btn-ghost btn-square btn-sm alert-close", "close", "Close", "Close", close));
    box.addEventListener("pointerenter", () => window.clearTimeout(timer));
    box.addEventListener("pointerleave", wait);
    host.append(box);
    while (host.children.length > MOST_TOASTS) host.firstElementChild!.remove();
    raise();
    wait();
  };
}
