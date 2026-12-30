// One version in the History tab, and the words for when it was saved.

import type { HistoryEntry } from "../../api/projects.ts";
import { m } from "../../paraglide/messages.js";
import { getLocale } from "../../paraglide/runtime.js";
import { commitAddress } from "../../shared/git-hosts.ts";
import { HISTORY_HASH, HISTORY_TIME } from "../../ui/classes.ts";
import { el } from "../../ui/dom.ts";
import { glyphButton } from "../../ui/glyphs.ts";
import { skeleton } from "../../ui/skeleton.ts";

export interface VersionActions {
  compare(entry: HistoryEntry): void;
  bringBack(entry: HistoryEntry): void;
}

export interface VersionRow {
  item: HTMLElement;
  /** Where to say what the version changed. */
  changes: HTMLElement;
}

/** The note of a save nobody wrote one for. */
const PLAIN_NOTE = /^(?:Save|Update) \S+\.slate$/;

const dateLocale = (): string => (getLocale() === "de" ? "de-DE" : "en-GB");

export function dayOf(date: string): string {
  const day = new Date(date);
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (day.toDateString() === today.toDateString()) return m.versions_today();
  if (day.toDateString() === yesterday.toDateString()) return m.versions_yesterday();
  return day.toLocaleDateString(dateLocale(), { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

function timeOf(date: string): HTMLElement {
  const time = el("time", HISTORY_TIME, new Date(date).toLocaleTimeString(dateLocale(), { hour: "2-digit", minute: "2-digit" }));
  time.dateTime = date;
  return time;
}

/** The short id of a version, a link when a git provider shows it. */
function hashOf({ hash, short }: HistoryEntry, remote: string | null): HTMLElement {
  const web = remote && commitAddress(remote, hash);
  const node = el(web ? "a" : "span", HISTORY_HASH, short);
  if (web) Object.assign(node, { href: web, target: "_blank", rel: "noreferrer", title: m.versions_open_provider() });
  return node;
}

export function versionRow(entry: HistoryEntry, remote: string | null, { compare, bringBack }: VersionActions): VersionRow {
  const head = el("div", "history-version-head flex items-center gap-2 text-base");
  head.append(
    timeOf(entry.date),
    el("strong", "history-note min-w-0 truncate font-semibold", PLAIN_NOTE.test(entry.subject) ? m.versions_saved() : entry.subject),
    el("span", "flex-1 min-w-0 truncate text-muted text-sm max-[601px]:invisible", entry.author),
    hashOf(entry, remote),
    glyphButton("btn btn-link btn-xs", "compare", m.versions_compare(), m.versions_compare_open(), () => compare(entry)),
    glyphButton("btn btn-link btn-xs", "restore", m.versions_bring_back(), m.versions_bring_back_title(), () => bringBack(entry)),
  );
  const changes = el("div", "history-what pl-12 max-[601px]:pl-0");
  changes.append(skeleton("changes"));
  const item = el("li", "history-version pt-2.5 pb-3 px-0 border-b border-b-base-300");
  item.append(head, changes);
  return { item, changes };
}
