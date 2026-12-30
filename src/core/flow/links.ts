// Where layers lead: to a screen, optionally to one state of it.

import type { NodeLink, DesignNode } from "../design/model.ts";

export type Outcome = Omit<NodeLink, "or">;

/** Everywhere a layer leads, normalized; more than one place when it depends on a condition. */
export function linksOf(node: DesignNode): Outcome[] {
  if (!node.link) return [];
  return [node.link, ...(node.link.or ?? [])].flatMap((link) => {
    const screen = link.screen.trim();
    const state = link.state?.trim();
    const when = link.when?.trim();
    return screen ? [{ screen, ...(state ? { state } : {}), ...(when ? { when } : {}) }] : [];
  });
}

/** Where a layer leads first of all, or null when it has no link (or an empty target). */
export const linkOf = (node: DesignNode): Outcome | null => linksOf(node)[0] ?? null;

/** Gives a layer these outcomes instead of the ones it has. */
export function setLinks(node: DesignNode, [first, ...others]: Outcome[]): void {
  if (first) node.link = { ...first, ...(others.length > 0 ? { or: others } : {}) };
  else delete node.link;
}
