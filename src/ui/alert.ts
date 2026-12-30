// Messages that say by their color and icon how serious they are.

import { glyph } from "./glyphs.ts";
import { m } from "../paraglide/messages.js";

export type Level = "error" | "warning" | "info" | "success";
/** Shows a message for a moment. */
export type Toast = (message: string, level?: Level) => void;

export const LEVELS: readonly Level[] = ["error", "warning", "info", "success"];
const NAMES: Record<Level, () => string> = { error: m.checks_error, warning: m.checks_warning, info: m.ui_level_note, success: m.ui_done };

export function levelIcon(level: Level): Element {
  const icon = glyph(level);
  icon.classList.add("level-icon", `level-${level}`);
  icon.removeAttribute("aria-hidden");
  icon.setAttribute("role", "img");
  icon.setAttribute("aria-label", NAMES[level]());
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
