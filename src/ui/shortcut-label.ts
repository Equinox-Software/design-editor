// Names of shortcuts as they are printed on the user's keyboard.

const isMac = /Mac|iPhone|iPad/.test(navigator.platform);

/** Whether to show shortcuts: a phone or tablet that is used by touch has no keys to press. */
export const showsShortcuts = (): boolean => !window.matchMedia("(pointer: coarse)").matches;

/** A shortcut as the user's keyboard labels it. */
export const keys = (key: string, shift = false): string => (isMac ? `${shift ? "⇧" : ""}⌘${key}` : `Ctrl+${shift ? "Shift+" : ""}${key}`);
