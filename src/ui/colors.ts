// The colors a color field offers: those picked lately and those the design uses.

import { resolveColor } from "../core/design/tokens.ts";
import { walkNodes } from "../core/design/tree.ts";
import type { Editor } from "../core/editing/state.ts";
import { safeLocalStorage, type StorageLike } from "../platform/design-storage.ts";
import { readStored, writeStored } from "../platform/stored-value.ts";

const RECENT_COLORS_KEY = "slate.recent-colors";
const RECENT_LIMIT = 8;
const USED_LIMIT = 12;
const COLOR_VALUE = /^(?:#[0-9a-f]{3,8}|@[\w-]+)$/i;
const SIX_DIGITS = /^#[0-9a-f]{6}/i;

let sessionRecentColors: string[] = [];

/** The color without its transparency, as a color input takes it. */
export const hexOr = (value: string, fallback: string): string => (SIX_DIGITS.test(value) ? value.slice(0, 7) : fallback);

/** Recently picked color values (tokens or hex), newest first. */
export function recentColors(storage: StorageLike | null = safeLocalStorage()): string[] {
  const stored = readStored(RECENT_COLORS_KEY, storage);
  const saved = Array.isArray(stored) ? stored.filter((value): value is string => typeof value === "string" && COLOR_VALUE.test(value)) : [];
  if (saved.length > 0) sessionRecentColors = saved.slice(0, RECENT_LIMIT);
  return [...sessionRecentColors];
}

/** Remembers a color for the recent swatches. */
export function rememberColor(value: string, storage: StorageLike | null = safeLocalStorage()): void {
  const color = value.trim();
  if (!COLOR_VALUE.test(color)) return;
  sessionRecentColors = [color, ...sessionRecentColors.filter((entry) => entry !== color)].slice(0, RECENT_LIMIT);
  writeStored(RECENT_COLORS_KEY, sessionRecentColors, storage);
}

/** Distinct plain colors used by the layers of the document, in the order of the layers. */
export function documentColors(editor: Editor): string[] {
  const found = new Set<string>();
  const add = (value: string | undefined): void => {
    if (!value || value === "none" || value.startsWith("@")) return;
    const resolved = resolveColor(editor.doc, value);
    if (SIX_DIGITS.test(resolved)) found.add(resolved);
  };
  walkNodes(editor.doc.root, (node) => {
    add(node.fill);
    if (node.type === "text" || node.type === "icon") add(node.textColor);
    add(node.border?.color);
    for (const run of node.runs ?? []) add(run.color);
  });
  return [...found].slice(0, USED_LIMIT);
}
