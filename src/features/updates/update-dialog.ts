// Replaces the page with its newest version: shows what is new, gets the file,
// checks it and writes it over the one the browser has open.

import { UpdateError } from "../../api/updates.ts";
import type { ChangelogRelease } from "../../core/changelog.ts";
import type { PublishedVersion, Version } from "../../core/updates.ts";
import type { PageFile } from "../../platform/page-file.ts";
import { m } from "../../paraglide/messages.js";
import { getLocale } from "../../paraglide/runtime.js";
import { errorMessage } from "../../shared/text.ts";
import { say } from "../../ui/alert.ts";
import { button, el } from "../../ui/dom.ts";
import { removeAfterExit } from "../../ui/leave.ts";
import { newsList } from "../../ui/news-list.ts";
import { skeleton } from "../../ui/skeleton.ts";

export interface UpdateDialogOptions {
  own: Version;
  newest: PublishedVersion;
  file: PageFile;
  /** What this version does not have yet; null when nothing is written down. */
  news: Promise<ChangelogRelease | null>;
  download(progress: (share: number) => void): Promise<Blob>;
  /** Whether a file is the page of a version. */
  isPageOf(text: string, version: Version): boolean;
  /** Keeps the open design for the page that comes next; rejects when it cannot. */
  keepDesign(): Promise<void>;
  /** Hands a file to the person where the browser cannot write one. */
  save(name: string, content: Blob): void;
  reload(): void;
}

export const versionDate = ({ date }: Version): string => new Date(date).toLocaleDateString(getLocale(), { day: "numeric", month: "long", year: "numeric" });

/** With the time when both are of the same day. */
function versionNames(own: Version, newest: Version): { from: string; to: string } {
  if (versionDate(own) !== versionDate(newest)) return { from: versionDate(own), to: versionDate(newest) };
  const withTime = ({ date }: Version): string => new Date(date).toLocaleString(getLocale(), { dateStyle: "long", timeStyle: "short" });
  return { from: withTime(own), to: withTime(newest) };
}

export const updateProblem = (cause: unknown): string =>
  cause instanceof UpdateError
    ? { host: m.update_trouble_host, missing: m.update_trouble_missing, offline: m.update_trouble_offline, mismatch: m.update_trouble_mismatch }[
        cause.trouble
      ]()
    : errorMessage(cause);

export function openUpdateDialog(options: UpdateDialogOptions): void {
  const { own, newest, file } = options;
  const dialog = el("dialog", "ask update");
  dialog.setAttribute("aria-labelledby", "update-title");
  const title = el("h2", "", m.update_title());
  title.id = "update-title";
  const versions = el("p", "update-versions", m.update_versions(versionNames(own, newest)));

  const news = el("div", "update-news");
  news.append(skeleton("requirements"));
  options.news.then(
    (release) => news.replaceChildren(release ? newsList(release) : el("p", "", m.update_no_news())),
    () => news.replaceChildren(el("p", "", m.update_no_news())),
  );

  const how = el("p", "update-how");
  const place = el("code", "", file.path);
  const progress = el("progress", "progress progress-primary hidden");
  progress.setAttribute("aria-label", m.update_downloading());
  const status = el("p", "connect-status");
  status.setAttribute("role", "status");
  const later = button("btn btn-outline btn-sm", m.update_later(), () => dialog.close());
  const start = button("btn btn-primary btn-sm", m.update_now(), () => void run());
  const foot = el("footer");
  foot.append(later, start);

  const explain = async (): Promise<void> => {
    if (!file.canReplace) how.replaceChildren(m.update_how_download(), place);
    else if (await file.isKnown()) how.replaceChildren();
    else how.replaceChildren(m.update_how_pick(), place);
  };

  const showProgress = (share: number): void => {
    progress.classList.remove("hidden");
    progress.value = share;
  };

  /** Replaces the file; false when the person did not allow it. */
  const replaceFile = async (): Promise<boolean> => {
    const text = await file.open();
    if (text === null) return false;
    // Another window may have updated the file already.
    if (options.isPageOf(text, newest)) return true;
    if (!options.isPageOf(text, own)) {
      await file.forget();
      throw new Error(m.update_wrong_file());
    }
    say(status, m.update_downloading(), "busy");
    const page = await options.download(showProgress);
    say(status, m.update_writing(), "busy");
    await file.replace(page);
    return true;
  };

  const run = async (): Promise<void> => {
    start.disabled = true;
    say(status, "");
    try {
      if (file.canReplace) {
        if (!(await replaceFile())) return say(status, m.update_not_allowed(), "info");
        await options.keepDesign();
        return options.reload();
      }
      say(status, m.update_downloading(), "busy");
      options.save(file.name, await options.download(showProgress));
      await options.keepDesign();
      say(status, m.update_then_reload(), "success");
      start.replaceWith(button("btn btn-primary btn-sm", m.update_reload(), options.reload));
    } catch (cause) {
      say(status, updateProblem(cause), "error");
      void explain();
    } finally {
      progress.classList.add("hidden");
      start.disabled = false;
    }
  };

  dialog.append(title, versions, news, how, progress, status, foot);
  dialog.addEventListener("keydown", (event) => event.stopPropagation());
  dialog.addEventListener("close", () => removeAfterExit(dialog));
  document.body.append(dialog);
  void explain();
  dialog.showModal();
  start.focus();
}
