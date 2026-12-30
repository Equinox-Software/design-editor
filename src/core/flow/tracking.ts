// Which epics, stories and requirements a design covers. The design only keeps
// references, `tracks "SHOP-12"`; titles and statuses come from Jira and
// Confluence. Pure data, no DOM.

import type { DesignDoc, DesignNode } from "../design/model.ts";
import { stepFrame, stepName } from "./stories.ts";
import { walkNodes } from "../design/tree.ts";
import { DEFAULT_STATE, screenIdOf, screenStateOf } from "./screens.ts";

/** "SHOP-12" in Jira, "page:123" or "page:123#R-1" in Confluence. */
export type Reference = string;

export interface TrackedItem {
  ref: Reference;
  kind: "epic" | "story" | "page" | "requirement";
  /** What Jira calls it, such as "Story" or "Bug". */
  type: string;
  title: string;
  status: string | null;
  progress: "new" | "doing" | "done" | null;
  url: string;
  /** The epic of a story, the page of a requirement. */
  parent: Reference | null;
}

export type Source = { kind: "issue" | "project" | "page" | "jql"; value: string };

export const ISSUE_KEY = /^[A-Z][A-Z0-9_]+-\d+$/;
const PROJECT_KEY = /^[A-Z][A-Z0-9_]+$/;

export const isReference = (text: string): boolean => ISSUE_KEY.test(text) || /^page:\d+(?:#.+)?$/.test(text);

/** Reads what somebody types or pastes: a key, a link to an issue or a page, or a JQL query. */
export function parseSource(text: string): Source | null {
  const value = text.trim();
  if (/^https?:\/\//i.test(value)) {
    const page = /\/pages\/(?:edit-v2\/)?(\d+)/.exec(value)?.[1] ?? /[?&]pageId=(\d+)/.exec(value)?.[1];
    if (page) return { kind: "page", value: page };
    const issue = /(?:\/browse\/|\/issues\/|[?&]selectedIssue=)([A-Z][A-Z0-9_]+-\d+)/.exec(value)?.[1];
    if (issue) return { kind: "issue", value: issue };
    const project = /\/projects\/([A-Z][A-Z0-9_]+)(?:[/?#]|$)/.exec(value)?.[1];
    return project ? { kind: "project", value: project } : null;
  }
  const page = /^page:(\d+)$/.exec(value)?.[1];
  if (page) return { kind: "page", value: page };
  if (ISSUE_KEY.test(value.toUpperCase())) return { kind: "issue", value: value.toUpperCase() };
  if (PROJECT_KEY.test(value)) return { kind: "project", value };
  return /[=~<>]|\bin\s*\(/i.test(value) ? { kind: "jql", value } : null;
}

/** How a source is kept in the project. */
export const sourceText = ({ kind, value }: Source): string => (kind === "page" ? `page:${value}` : value);

const decode = (html: string): string =>
  html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(x?)([\da-f]+);/gi, (_, hex: string, code: string) => String.fromCodePoint(Math.min(0x10ffff, Number.parseInt(code, hex ? 16 : 10))))
    .replace(
      /&(lt|gt|quot|apos|amp|auml|ouml|uuml|Auml|Ouml|Uuml|szlig|ndash|mdash|rsquo|lsquo|ldquo|rdquo|bdquo|hellip|rarr);/g,
      (_, name: string) => ENTITIES[name],
    )
    .replace(/\s+/g, " ")
    .trim();
const ENTITIES: Record<string, string> = {
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  amp: "&",
  auml: "ä",
  ouml: "ö",
  uuml: "ü",
  Auml: "Ä",
  Ouml: "Ö",
  Uuml: "Ü",
  szlig: "ß",
  ndash: "–",
  mdash: "—",
  rsquo: "’",
  lsquo: "‘",
  ldquo: "“",
  rdquo: "”",
  bdquo: "„",
  hellip: "…",
  rarr: "→",
};

const REQUIREMENT_ID = /^[A-Za-z]{0,8}[-_. ]?\d+(?:[.-]\d+)*[a-z]?$/;

/** The requirements of a Confluence page: table rows that start with a number such as "R-12", else its headings. */
export function readRequirements(storage: string): Array<{ id: string; title: string }> {
  const found = new Map<string, string>();
  for (const [, row] of storage.matchAll(/<tr\b[^>]*>([^]*?)<\/tr>/g)) {
    const cells = Array.from(row.matchAll(/<t[dh]\b[^>]*>([^]*?)<\/t[dh]>/g), ([, cell]) => decode(cell));
    const title = cells.slice(1).find((cell) => cell !== "");
    if (REQUIREMENT_ID.test(cells[0] ?? "") && title && !found.has(cells[0])) found.set(cells[0], title);
  }
  if (found.size === 0) {
    for (const [, heading] of storage.matchAll(/<h[1-4]\b[^>]*>([^]*?)<\/h[1-4]>/g)) {
      const title = decode(heading);
      if (title && !found.has(title)) found.set(title, title);
    }
  }
  return [...found].map(([id, title]) => ({ id, title }));
}

/** A layer that covers an item. */
export interface Coverage {
  id: string;
  name: string;
  screen: string;
  /** The story of the design that leads there, when the layer itself has no reference. */
  story?: string;
}

/** Every reference in the design with the layers that carry it, and the screens of the stories written for it. */
export function coverageOf(doc: DesignDoc): Map<Reference, Coverage[]> {
  const found = new Map<Reference, Coverage[]>();
  for (const frame of doc.root) {
    const state = screenStateOf(frame);
    const screen = `${screenIdOf(frame)}${state === DEFAULT_STATE ? "" : ` · ${state}`}`;
    walkNodes([frame], (node) => {
      for (const ref of node.tracks ?? [])
        found.set(ref, [...(found.get(ref) ?? []), { id: node.id, name: node === frame ? screen : `${screen} › ${node.name}`, screen }]);
    });
  }
  for (const story of doc.stories ?? []) {
    for (const ref of story.tracks ?? []) {
      const places = found.get(ref) ?? [];
      for (const step of story.steps) {
        const frame = stepFrame(doc, step);
        if (frame && !places.some(({ id }) => id === frame.id)) places.push({ id: frame.id, name: stepName(step), screen: stepName(step), story: story.id });
      }
      if (places.length > 0) found.set(ref, places);
    }
  }
  return found;
}

export interface TrackedGroup {
  /** The epic or page; null for items without one. */
  head: TrackedItem | null;
  items: TrackedItem[];
  designed: number;
}

/** Items under their epic or page. An epic without stories stands for itself. */
export function groupItems(items: TrackedItem[], coverage: ReadonlyMap<Reference, unknown>): TrackedGroup[] {
  const heads = new Map(items.filter(({ kind }) => kind === "epic" || kind === "page").map((item) => [item.ref, item]));
  const groups = new Map<Reference | null, TrackedItem[]>([...heads.keys()].map((ref) => [ref, []]));
  for (const item of items) {
    if (heads.has(item.ref)) continue;
    const key = item.parent !== null && heads.has(item.parent) ? item.parent : null;
    const members = groups.get(key);
    if (members) members.push(item);
    else groups.set(key, [item]);
  }
  return [...groups].map(([ref, members]) => ({
    head: ref === null ? null : heads.get(ref)!,
    items: members,
    designed: members.filter((item) => coverage.has(item.ref)).length,
  }));
}

export function addReference(nodes: Iterable<DesignNode>, ref: Reference): void {
  for (const node of nodes) if (!node.tracks?.includes(ref)) node.tracks = [...(node.tracks ?? []), ref];
}

export function removeReference(from: Pick<DesignNode, "tracks">, ref: Reference): void {
  const rest = from.tracks?.filter((other) => other !== ref) ?? [];
  if (rest.length > 0) from.tracks = rest;
  else delete from.tracks;
}

/** Adds a reference, or takes it away when all of the layers have it. */
export function toggleReference(nodes: readonly DesignNode[], ref: Reference): void {
  if (nodes.every((node) => node.tracks?.includes(ref))) nodes.forEach((node) => removeReference(node, ref));
  else addReference(nodes, ref);
}
