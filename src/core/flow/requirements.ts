// The requirements written in the design itself, next to the ones Jira and
// Confluence keep (see tracking.ts). Layers refer to both in the same way.

import type { DesignDoc, Requirement } from "../design/model.ts";
import { type Reference, removeReference, type TrackedItem } from "./tracking.ts";
import { walkNodes } from "../design/tree.ts";

const OWN_ID = /^R-(\d+)$/;
const GROUP = "group:";

export const isOwnRequirement = (ref: Reference): boolean => OWN_ID.test(ref);

export const findRequirement = (doc: DesignDoc, id: string): Requirement | undefined => doc.requirements?.find((entry) => entry.id === id);

/** The next free number. One that layers still refer to is not given out again. */
function nextId(doc: DesignDoc): string {
  let last = 0;
  const count = (ref: string): void => void (last = Math.max(last, Number(OWN_ID.exec(ref)?.[1] ?? 0)));
  doc.requirements?.forEach(({ id }) => count(id));
  walkNodes(doc.root, (node) => node.tracks?.forEach(count));
  doc.stories?.forEach((story) => story.tracks?.forEach(count));
  return `R-${last + 1}`;
}

const BULLET = /^(?:[-*•–]|\d+[.)])\s+(?:\[[ xX]?\]\s+)?/;
const HEADING = /^#{1,6}\s+(.+)$/;

/** Adds one requirement per line. Bullets are left out, and a Markdown heading names the group of what follows. */
export function addRequirements(doc: DesignDoc, text: string, group = ""): string[] {
  const added: string[] = [];
  let current = group.trim();
  for (const line of text.split(/\r?\n/)) {
    const heading = HEADING.exec(line.trim());
    if (heading) current = heading[1].trim();
    const title = heading ? "" : line.trim().replace(BULLET, "").trim();
    if (!title) continue;
    const requirement: Requirement = { id: nextId(doc), title, ...(current ? { group: current } : {}) };
    (doc.requirements ??= []).push(requirement);
    added.push(requirement.id);
  }
  return added;
}

/** Changes a requirement; an empty group or empty details are left out, an empty title is ignored. */
export function changeRequirement(doc: DesignDoc, id: string, change: Partial<Omit<Requirement, "id">>): void {
  const target = findRequirement(doc, id);
  if (!target) return;
  if (change.title?.trim()) target.title = change.title.trim();
  for (const key of ["group", "details"] as const) {
    if (change[key] === undefined) continue;
    const value = change[key].trim();
    if (value) target[key] = value;
    else delete target[key];
  }
}

/** Removes a requirement and every reference to it. */
export function removeRequirement(doc: DesignDoc, id: string): void {
  const rest = doc.requirements?.filter((entry) => entry.id !== id) ?? [];
  if (rest.length > 0) doc.requirements = rest;
  else delete doc.requirements;
  walkNodes(doc.root, (node) => removeReference(node, id));
  doc.stories?.forEach((story) => removeReference(story, id));
}

/** The group of requirements without one. */
export const isUngrouped = ({ ref }: TrackedItem): boolean => ref === GROUP;

/** The requirements of the design in the form of those from elsewhere, each group with a head. */
export function ownItems(doc: DesignDoc): TrackedItem[] {
  const base = { status: null, progress: null, url: "" };
  const own = doc.requirements ?? [];
  const groups = [...new Set(own.map(({ group = "" }) => group))];
  return [
    ...groups.map((name): TrackedItem => ({ ...base, ref: GROUP + name, kind: "page", type: "", title: name || "Written in this design", parent: null })),
    ...own.map(({ id, title, group = "" }): TrackedItem => ({ ...base, ref: id, kind: "requirement", type: id, title, parent: GROUP + group })),
  ];
}

/** What a layer can cover; the groups of the design are only headings. */
export const linkable = (items: readonly TrackedItem[]): TrackedItem[] => items.filter(({ ref }) => !ref.startsWith(GROUP));

/** Items whose key or title has every word of a search, those nothing covers yet first. */
export function findItems(items: readonly TrackedItem[], query: string, covered: ReadonlyMap<Reference, unknown>): TrackedItem[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const fitting = linkable(items).filter(({ ref, type, title }) => {
    const text = `${ref} ${type} ${title}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
  return [...fitting.filter(({ ref }) => !covered.has(ref)), ...fitting.filter(({ ref }) => covered.has(ref))];
}
