// Greets with what is new after an update, with a link to the changelog.

import { type ChangelogRelease, itemKeys, parseChangelog, unseenNews } from "../../core/product/changelog.ts";
import { embeddedAssets } from "../../core/design/embedded.ts";
import { safeLocalStorage, type StorageLike } from "../../platform/design-storage.ts";
import { createDialog } from "../../ui/dialog.ts";
import { button, el } from "../../ui/dom.ts";
import { getLocale } from "../../paraglide/runtime.js";
import { m } from "../base/i18n.ts";
import { newsList } from "../../ui/news-list.ts";

export const WHATS_NEW_KEY = "slate.whats-new.items";

export interface WhatsNewOptions {
  storage?: StorageLike | null;
  /** Opens the full changelog in the docs view. */
  openChangelog?: () => void;
  /** Suppress the card on a fresh browser where the welcome tour runs instead. */
  firstRun?: boolean;
}

export interface News {
  latest: ChangelogRelease;
  releases: ChangelogRelease[];
}

export interface WhatsNewHandle {
  dialog: HTMLDialogElement;
  close(): void;
}

/** The entries this browser has shown; null when it never showed any. */
function seenItems(storage: StorageLike | null): Set<string> | null {
  try {
    const keys = storage?.getItem(WHATS_NEW_KEY);
    return keys ? new Set(keys.split(" ")) : null;
  } catch {
    return null;
  }
}

function markSeen(news: News, storage: StorageLike | null): void {
  try {
    storage?.setItem(WHATS_NEW_KEY, [...itemKeys(news.releases)].join(" "));
  } catch {
    // Storage may be full or unavailable; the dialog still opens from the menu.
  }
}

async function defaultMarkdown(): Promise<string | null> {
  const embedded = embeddedAssets()?.docs?.pages.changelog;
  if (embedded !== undefined) return embedded;
  try {
    const response = await fetch(new URL("api/docs/changelog", document.baseURI));
    if (response.ok) return await response.text();
  } catch {
    // Offline or a single-file copy without embedded docs; no card is shown.
  }
  return null;
}

const dayOf = (date: string): string =>
  Number.isNaN(Date.parse(date)) ? date : new Date(date).toLocaleDateString(getLocale(), { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

let active: WhatsNewHandle | null = null;

/** Shows the news of a release. */
export function showWhatsNew(release: ChangelogRelease, options: Pick<WhatsNewOptions, "openChangelog"> & { isUpdate?: boolean } = {}): WhatsNewHandle {
  if (active) {
    active.dialog.focus();
    return active;
  }
  const dialog = createDialog({ title: release.title, size: "medium", className: "whats-new", onClose: () => (active = null) });
  const kicker = el("span", "basis-full text-primary text-xs font-bold tracking-[0.08em] uppercase");
  kicker.textContent = `${options.isUpdate ? m.whats_new_updated() : m.whats_new()}${release.date ? ` · ${dayOf(release.date)}` : ""}`;
  dialog.head.prepend(kicker);
  if (options.openChangelog)
    dialog.foot.append(
      button("btn btn-outline btn-sm", m.open_changelog(), () => {
        dialog.close();
        options.openChangelog!();
      }),
    );
  // The focus is on the news, so that the arrow keys scroll them.
  dialog.body.tabIndex = -1;
  dialog.body.append(newsList(release));
  dialog.open(dialog.body);
  active = { dialog: dialog.element, close: dialog.close };
  return active;
}

/** All releases, when the newest has something to tell. */
export async function readNews(loadMarkdown: () => Promise<string | null> = defaultMarkdown): Promise<News | null> {
  const releases = parseChangelog((await loadMarkdown()) ?? "");
  return releases[0]?.items.length > 0 ? { latest: releases[0], releases } : null;
}

/** Shows what this browser has not shown yet. On the first run the welcome tour comes instead. */
export function greetWithNews(news: News, options: WhatsNewOptions = {}): WhatsNewHandle | null {
  const storage = options.storage === undefined ? safeLocalStorage() : options.storage;
  const seen = seenItems(storage);
  markSeen(news, storage);
  if (options.firstRun) return null;
  const fresh = seen ? unseenNews(news.releases, seen) : news.latest;
  return fresh && showWhatsNew(fresh, { ...options, isUpdate: true });
}
