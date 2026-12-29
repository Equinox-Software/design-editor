// Names of shortcuts as they are printed on the user's keyboard.

const isMac = /Mac|iPhone|iPad/.test(navigator.platform);

/** A shortcut as the user's keyboard labels it. */
export const keys = (key: string, shift = false): string => (isMac ? `${shift ? "⇧" : ""}⌘${key}` : `Ctrl+${shift ? "Shift+" : ""}${key}`);
