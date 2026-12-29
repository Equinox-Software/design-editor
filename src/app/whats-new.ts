// A compact "what changed" card shown after an update, with a link to the changelog.

import { highlightsOf, latestRelease, releaseIsUnseen, type ChangelogRelease } from "../core/changelog.ts";
import { embeddedAssets } from "../core/embedded.ts";
import { safeLocalStorage, type StorageLike } from "../platform/design-storage.ts";
import { el } from "../ui/dom.ts";
import { m } from "./i18n.ts";

export const WHATS_NEW_KEY = "slate.whats-new.seen";

export interface WhatsNewOptions {
  storage?: StorageLike | null;
  /** Test or offline override for the changelog Markdown. */
  loadMarkdown?: () => Promise<string | null>;
  /** Opens the full changelog in the docs view. */
  openChangelog?: () => void;
  /** Suppress the card on a fresh browser where the welcome tour runs instead. */
  firstRun?: boolean;
  /** Show the newest release even when it was seen before. */
  force?: boolean;
}

export interface WhatsNewHandle {
  dialog: HTMLDialogElement;
  close(): void;
}

/** The release id remembered in browser storage, if any. */
export function seenRelease(storage: StorageLike | null = safeLocalStorage()): string | null {
  try {
    return storage?.getItem(WHATS_NEW_KEY) || null;
  } catch {
    return null;
  }
}

export function markReleaseSeen(releaseId: string, storage: StorageLike | null = safeLocalStorage()): void {
  try {
    storage?.setItem(WHATS_NEW_KEY, releaseId);
  } catch {
    // Storage may be full or unavailable; the card still opens from the menu.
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

let active: WhatsNewHandle | null = null;

/** Puts the compact highlights card on screen for one release. */
export function showWhatsNew(release: ChangelogRelease, options: Pick<WhatsNewOptions, "storage" | "openChangelog"> = {}): WhatsNewHandle {
  if (active) {
    active.dialog.focus();
    return active;
  }
  const storage = options.storage === undefined ? safeLocalStorage() : options.storage;
  const dialog = el("dialog", "whats-new") as HTMLDialogElement;
  dialog.setAttribute("aria-labelledby", "whats-new-title");
  dialog.setAttribute("closedby", "any");

  const card = el("div", "whats-new-card");
  const head = el("header", "whats-new-head");
  const heading = el("div", "whats-new-heading");
  const kicker = el("span", "whats-new-kicker");
  kicker.textContent = `${m.whats_new()}${release.date ? ` · ${release.date}` : ""}`;
  const title = el("h2", "whats-new-title");
  title.id = "whats-new-title";
  title.textContent = release.title;
  heading.append(kicker, title);
  const closeButton = el("button", "icon-btn whats-new-close", "×");
  closeButton.type = "button";
  closeButton.setAttribute("aria-label", m.whats_new_close());
  closeButton.title = m.close();
  head.append(heading, closeButton);

  const list = el("ul", "whats-new-list");
  for (const item of highlightsOf(release, 6)) {
    const row = el("li", "whats-new-item");
    const badge = el("span", "whats-new-badge");
    badge.textContent = item.section;
    const copy = el("div", "whats-new-copy");
    const itemTitle = el("strong", "whats-new-item-title");
    itemTitle.textContent = item.title || item.detail;
    if (item.title) {
      const detail = el("span", "whats-new-item-detail");
      detail.textContent = item.detail;
      copy.append(itemTitle, detail);
    } else {
      copy.append(itemTitle);
    }
    row.append(badge, copy);
    list.appendChild(row);
  }

  const foot = el("footer", "whats-new-foot");
  const note = el("span", "whats-new-note");
  note.textContent = m.whats_new_note();
  const actions = el("div", "whats-new-actions");
  if (options.openChangelog) {
    const changelog = el("button", "ghost-btn", m.open_changelog());
    changelog.type = "button";
    changelog.addEventListener("click", () => {
      close();
      options.openChangelog!();
    });
    actions.appendChild(changelog);
  }
  const gotIt = el("button", "primary-btn", m.got_it());
  gotIt.type = "button";
  gotIt.addEventListener("click", () => close());
  actions.appendChild(gotIt);
  foot.append(note, actions);

  card.append(head, list, foot);
  dialog.appendChild(card);

  let closed = false;
  const close = (): void => {
    if (closed) return;
    closed = true;
    active = null;
    dialog.remove();
    markReleaseSeen(release.id, storage);
  };
  closeButton.addEventListener("click", close);
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) close();
  });
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    close();
  });
  dialog.addEventListener("keydown", (event) => event.stopPropagation());
  document.body.appendChild(dialog);
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
  markReleaseSeen(release.id, storage);
  active = { dialog, close };
  return active;
}

/** Shows the newest release card only when the browser has not seen it yet. */
export async function maybeShowWhatsNew(options: WhatsNewOptions = {}): Promise<WhatsNewHandle | null> {
  const storage = options.storage === undefined ? safeLocalStorage() : options.storage;
  const markdown = await (options.loadMarkdown ?? defaultMarkdown)();
  if (!markdown) return null;
  const release = latestRelease(markdown);
  if (!release) return null;
  if (!options.force) {
    if (options.firstRun) {
      markReleaseSeen(release.id, storage);
      return null;
    }
    if (!releaseIsUnseen(seenRelease(storage), release.id)) return null;
  }
  return showWhatsNew(release, { ...options, storage });
}

/** Opens the newest highlights card on request, even after it was seen. */
export function openWhatsNew(options: Omit<WhatsNewOptions, "firstRun"> = {}): Promise<WhatsNewHandle | null> {
  return maybeShowWhatsNew({ ...options, force: true });
}
