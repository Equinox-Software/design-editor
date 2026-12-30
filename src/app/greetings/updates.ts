// Looks for a newer version of the page that was opened from disk, tells about
// it once, and starts replacing it. Pages from a server are current after a reload.

import { downloadVersion, readNewest, readNewestChangelog } from "../../api/updates.ts";
import { itemKeys, parseChangelog, unseenNews } from "../../core/product/changelog.ts";
import { embeddedAssets } from "../../core/design/embedded.ts";
import { buildMark, isNewer, type PublishedVersion, readPublished, type UpdateSource } from "../../core/product/updates.ts";
import type { UpdateSettings } from "../../features/settings/update-settings.ts";
import { openUpdateDialog, updateProblem, versionDate } from "../../features/updates/update-dialog.ts";
import { pageFile } from "../../platform/page-file.ts";
import { downloadFile } from "../../platform/rasterize.ts";
import { button } from "../../ui/dom.ts";
import { showGlyph } from "../../ui/glyphs.ts";
import { getLocale } from "../../paraglide/runtime.js";
import { m } from "../base/i18n.ts";
import { $, isReview } from "../base/page.ts";
import type { Preferences } from "../settings/preferences.ts";
import { readLocal, writeLocal } from "../base/storage.ts";
import { toast } from "../base/toast.ts";

const KEY = "slate.update";
const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
/** The first look waits until the design is on screen. */
const START_DELAY = 3000;

interface Remembered {
  /** Which source it was read from. */
  from: string;
  checkedAt: number;
  newest: PublishedVersion | null;
  /** The commit the person was told about. */
  told?: string;
}

export interface UpdateHooks {
  /** The settings show something else now. */
  changed(): void;
  keepDesign(): Promise<void>;
}

export interface Updates {
  settings(): UpdateSettings;
  /** Opens the dialog; null while there is no newer version. */
  readonly open: (() => void) | null;
}

const sourceKey = ({ url, branch }: UpdateSource): string => `${url}#${branch}`;

function readRemembered(from: string): Remembered {
  try {
    const found = JSON.parse(readLocal(KEY) ?? "null") as Partial<Remembered> | null;
    if (found?.from === from && typeof found.checkedAt === "number")
      return { from, checkedAt: found.checkedAt, newest: readPublished(found.newest), ...(found.told ? { told: found.told } : {}) };
  } catch {
    // Not written by this page.
  }
  return { from, checkedAt: 0, newest: null };
}

/** Null for a page that does not update itself. */
export function createUpdates(preferences: Preferences, hooks: UpdateHooks): Updates | null {
  const { build, docs } = embeddedAssets() ?? {};
  if (!build || location.protocol !== "file:" || isReview) return null;

  const chosen = (): UpdateSource => ({ url: preferences.get().updateUrl, branch: preferences.get().updateBranch });
  const source = (): UpdateSource => ({ url: chosen().url || build.source.url, branch: chosen().branch || build.source.branch });
  let known = readRemembered(sourceKey(source()));
  let state: "idle" | "checking" | "failed" = "idle";
  let problem = "";

  const newer = (): PublishedVersion | null => (known.newest && isNewer(known.newest, build) ? known.newest : null);

  const open = (): void => {
    const newest = newer();
    if (!newest) return;
    const from = source();
    openUpdateDialog({
      own: build,
      newest,
      file: pageFile(location.href),
      news: readNewestChangelog(from).then((markdown) => unseenNews(parseChangelog(markdown), itemKeys(parseChangelog(docs?.pages.changelog ?? "")))),
      download: (progress) => downloadVersion(from, newest, progress),
      isPageOf: (text, version) => text.includes(buildMark(version)),
      keepDesign: hooks.keepDesign,
      save: downloadFile,
      reload: () => location.reload(),
    });
  };

  const pill = button(
    "btn btn-outline btn-sm hidden relative text-primary after:absolute after:top-0.75 after:right-0.75 after:size-1.5 after:rounded-full after:bg-primary",
    "",
    open,
  );
  showGlyph(pill, "download", m.update_title(), m.update_title());
  $("#settings-open").before(pill);

  const show = (): void => {
    pill.classList.toggle("hidden", !newer());
    hooks.changed();
  };
  const remember = (next: Remembered): void => {
    known = next;
    writeLocal(KEY, JSON.stringify(known));
  };

  const tell = (): void => {
    const newest = newer();
    if (!newest || known.told === newest.commit) return;
    toast(m.update_ready({ date: versionDate(newest) }), "info");
    remember({ ...known, told: newest.commit });
  };

  const check = async (): Promise<void> => {
    if (state === "checking") return;
    const from = source();
    state = "checking";
    show();
    try {
      const newest = await readNewest(from);
      state = "idle";
      if (sourceKey(source()) !== sourceKey(from)) return void check();
      remember({ ...known, from: sourceKey(from), checkedAt: Date.now(), newest });
      tell();
    } catch (cause) {
      state = "failed";
      problem = updateProblem(cause);
    }
    show();
  };

  const checkWhenDue = (): void => {
    if (preferences.get().checkUpdates && Date.now() - known.checkedAt >= DAY) void check();
  };
  window.setTimeout(checkWhenDue, START_DELAY);
  window.setInterval(checkWhenDue, HOUR);
  pill.classList.toggle("hidden", !newer());

  return {
    settings() {
      const newest = newer();
      const time = known.checkedAt ? new Date(known.checkedAt).toLocaleString(getLocale(), { dateStyle: "medium", timeStyle: "short" }) : "";
      return {
        version: versionDate(build),
        state: state !== "idle" ? state : newest ? "available" : known.checkedAt ? "current" : "unknown",
        detail: state === "failed" ? problem : newest ? versionDate(newest) : time && m.update_checked_at({ time }),
        original: build.source,
        chosen: chosen(),
        choose({ url, branch }) {
          preferences.change({ ...preferences.get(), updateUrl: url, updateBranch: branch });
          known = readRemembered(sourceKey(source()));
          void check();
        },
        check: () => void check(),
        open,
      };
    },
    get open() {
      return newer() ? open : null;
    },
  };
}
