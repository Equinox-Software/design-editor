// Names of shortcuts as they are printed on the user's keyboard.

import { m } from "../paraglide/messages.js";

const isMac = /Mac|iPhone|iPad/.test(navigator.platform);

/** Whether to show shortcuts: a phone or tablet that is used by touch has no keys to press. */
export const showsShortcuts = (): boolean => !window.matchMedia("(pointer: coarse)").matches;

/** A shortcut as the user's keyboard labels it. */
export function keys(key: string, shift = false): string {
  if (isMac) return `${shift ? "⇧" : ""}⌘${key}`;
  return [m.ui_key_ctrl(), ...(shift ? [m.ui_key_shift()] : []), key].join("+");
}

/** A shortcut with the Alt key. */
export const altKey = (key: string): string => `${m.ui_key_alt()}+${key}`;
