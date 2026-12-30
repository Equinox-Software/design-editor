// How icons are named: in layers, in caches and by people.

import type { IconRef } from "../design/model.ts";
import { muiIcon, muiNameOf, isMuiVariant } from "./mui-icons.ts";

/** What an icon layer shows until somebody picks an icon. */
export const DEFAULT_ICON: IconRef = muiIcon("Star");

/** Stable identity of an icon reference, for caches and DOM keys. */
export function iconKey(ref: IconRef): string {
  return `${ref.set}:${ref.name}`;
}

/** Short name for layers: the MUI name where there is one, else "mdi:home". */
export function iconName(ref: IconRef): string {
  return muiNameOf(ref)?.name ?? iconKey(ref);
}

/** Human-readable form, e.g. "Home · MUI filled" or "mdi:home". */
export function iconLabel(ref: IconRef): string {
  const mui = muiNameOf(ref);
  return mui ? `${mui.name} · MUI ${mui.variant}` : iconKey(ref);
}

/**
 * Reads an icon reference from words: "mdi:home", "iconify mdi home",
 * "mui Home outlined" or a bare MUI name like "Home".
 */
export function parseIconRef(text: string): IconRef | null {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  const [head, second, third] = words;
  if (head.toLowerCase() === "mui" && second) return muiIcon(second, isMuiVariant(third) ? third : "filled");
  if (head.toLowerCase() === "iconify" && second && third) return { set: second, name: third };
  if (words.length === 1 && head.includes(":")) {
    const [set, ...rest] = head.split(":");
    if (set && rest.length > 0) return { set, name: rest.join(":") };
  }
  return muiIcon(head, isMuiVariant(second) ? second : "filled");
}
