// What the newer version brings, before it is taken.

import { UpdateError } from "../../api/updates.ts";
import type { ChangelogRelease } from "../../core/product/changelog.ts";
import type { Version } from "../../core/product/updates.ts";
import { m } from "../../paraglide/messages.js";
import { getLocale } from "../../paraglide/runtime.js";
import { errorMessage } from "../../shared/text.ts";
import { createDialog } from "../../ui/dialog.ts";
import { button, el } from "../../ui/dom.ts";
import { colorHead, newsList } from "../../ui/news-list.ts";
import { skeleton } from "../../ui/skeleton.ts";

export interface UpdateDialogOptions {
  own: Version;
  newest: Version;
  /** What this version does not have yet; null when nothing is written down. */
  news: Promise<ChangelogRelease | null>;
  update(): void;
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

export function openUpdateDialog({ own, newest, news, update }: UpdateDialogOptions): void {
  const dialog = createDialog({ title: m.update_ready(), size: "medium", className: "update" });
  colorHead(dialog, m.update_versions(versionNames(own, newest)));
  dialog.body.tabIndex = -1;
  dialog.body.append(skeleton("requirements"));
  const none = (): void => dialog.body.replaceChildren(el("p", "py-3 text-muted", m.update_no_news()));
  news.then((release) => (release ? dialog.body.replaceChildren(newsList(release)) : none()), none);
  const start = button("btn btn-primary btn-sm", m.update_now(), () => {
    dialog.close();
    update();
  });
  dialog.foot.append(start);
  dialog.open(start);
}
