// Messages that say by their color and icon how serious they are.

import { glyph } from "./glyphs.ts";
import { m } from "../paraglide/messages.js";

export type Level = "error" | "warning" | "info" | "success";
/** Shows a message for a moment. */
export type Toast = (message: string, level?: Level) => void;

export const LEVELS: readonly Level[] = ["error", "warning", "info", "success"];
const NAMES: Record<Level, () => string> = { error: m.checks_error, warning: m.checks_warning, info: m.ui_level_note, success: m.ui_done };

const COLORS: Record<Level, string> = {
  error: "[--level:var(--danger)]",
  warning: "[--level:var(--warning)]",
  info: "[--level:var(--info)]",
  success: "[--level:var(--success)]",
};

export function levelIcon(level: Level): Element {
  const icon = glyph(level);
  icon.classList.add(
    "level-icon",
    "flex-none",
    "size-4.5",
    "text-(color:--level)",
    "[.preview-info_&]:size-3.75",
    "[.code-status_&]:size-3.75",
    "[.flow-issue_&]:size-3.75",
    "[.jf-issue_&]:size-3.75",
    "[.code-status_&]:inline-block",
    "[.code-status_&]:mr-1.25",
    "[.code-status_&]:[vertical-align:-3px]",
    `level-${level}`,
    COLORS[level],
  );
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
  words.className = "alert-text flex-1 min-w-0 wrap-anywhere";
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
