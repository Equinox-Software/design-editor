// Looks for a newer version of the page that was opened from disk, tells about
// it, and changes to it. Pages from a server are current after a reload.

import { downloadVersion, readNewest, readNewestChangelog } from "../../api/updates.ts";
import { itemKeys, parseChangelog, unseenNews } from "../../core/product/changelog.ts";
import { embeddedAssets } from "../../core/design/embedded.ts";
import { folderAddress, guessDownloads, isGenuine, newestOf, readableFolder, readPackage } from "../../core/product/update-package.ts";
import { askHelper, findHelper } from "../../features/updates/ask-helper.ts";
import type { UpdateHelper } from "../../core/product/update-helper.ts";
import { awaitPackage, readGenuine } from "../../features/updates/await-package.ts";
import { readApart } from "../../platform/disk-files.ts";
import { toast } from "../base/toast.ts";
import {
  isNewer,
  PACKAGE_FILE,
  readPage,
  readPublished,
  signedInAddress,
  type PublishedVersion,
  type UpdateSource,
  type Version,
} from "../../core/product/updates.ts";
import type { UpdateSettings } from "../../features/settings/update-settings.ts";
import { openUpdateDialog, updateProblem, versionDate } from "../../features/updates/update-dialog.ts";
import { arrive, changePage } from "../../features/updates/page-change.ts";
import { showUpdateNotice, showUpdateReminder, showUpdateWait, type UpdateNotice } from "../../features/updates/update-notice.ts";
import { brokenVersion, dropPage, keepPage, keptVersion, pageCameUp, readKeptPage } from "../../platform/kept-page.ts";
import { downloadFile } from "../../platform/rasterize.ts";
import { readStored, writeStored } from "../../platform/stored-value.ts";
import { button } from "../../ui/dom.ts";
import { showGlyph } from "../../ui/glyphs.ts";
import { getLocale } from "../../paraglide/runtime.js";
import { m } from "../base/i18n.ts";
import { $, isReview } from "../base/page.ts";
import type { Preferences } from "../settings/preferences.ts";
import { browserLocal, readLocal, writeLocal } from "../base/storage.ts";

const KEY = "slate.update";
const DOWNLOADS = "slate.downloads";
const DAY = 24 * 60 * 60 * 1000;
const WEEK = 7 * DAY;
const HOUR = 60 * 60 * 1000;
/** The first look waits until the design is on screen. */
const START_DELAY = 3000;

interface Remembered {
  /** Which source it was read from. */
  from: string;
  checkedAt: number;
  newest: PublishedVersion | null;
  /** The commit the person does not want to hear about for now. */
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

const timeOf = (time: number): string => new Date(time).toLocaleString(getLocale(), { dateStyle: "medium", timeStyle: "short" });
const openLink = (href: string, target = ""): void => Object.assign(document.createElement("a"), { href, target, rel: "noreferrer" }).click();
const sourceKey = ({ url, branch }: UpdateSource): string => `${url}#${branch}`;

function readRemembered(from: string): Remembered {
  const found = readStored(KEY, browserLocal) as Partial<Remembered> | null;
  if (found?.from === from && typeof found.checkedAt === "number")
    return { from, checkedAt: found.checkedAt, newest: readPublished(found.newest), ...(found.told ? { told: found.told } : {}) };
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

  /** A newer version that is on this computer already. */
  let onDisk: { version: Version; page: string; changelog: string } | null = null;
  const { key } = build;
  if (build.downloads) writeLocal(DOWNLOADS, build.downloads);
  const ownFolder = new URL(".", location.href).href;
  const downloads = (): string | null =>
    folderAddress(preferences.get().downloadFolder) ?? folderAddress(readLocal(DOWNLOADS) ?? "") ?? guessDownloads(location.href);

  const newerPublished = (): PublishedVersion | null =>
    known.newest && isNewer(known.newest, build) && known.newest.commit !== brokenVersion() ? known.newest : null;
  const newer = (): Version | null => onDisk?.version ?? newerPublished();
  let notice: { commit: string; card: UpdateNotice } | null = null;

  const open = (): void => {
    const newest = newer();
    if (!newest) return;
    const { changelog = "" } = docs?.pages ?? {};
    openUpdateDialog({
      own: build,
      newest,
      news: (onDisk ? Promise.resolve(onDisk.changelog) : readNewestChangelog(source())).then((markdown) =>
        unseenNews(parseChangelog(markdown), itemKeys(parseChangelog(changelog))),
      ),
      update: () => void showNotice(newest).update(),
    });
  };

  const readVersion = async (progress: (share: number) => void): Promise<[Version, string]> => {
    if (onDisk) return [onDisk.version, onDisk.page];
    const newest = newerPublished()!;
    return [newest, await (await downloadVersion(source(), newest, progress)).text()];
  };

  const showNotice = (newest: Version): UpdateNotice => {
    if (notice?.commit === newest.commit) return notice.card;
    notice?.card.close();
    const card = showUpdateNotice({
      date: versionDate(newest),
      showNews: open,
      problem: updateProblem,
      async update(progress) {
        const [version, page] = await readVersion((share) => progress("download", share));
        progress("keep", 0);
        await hooks.keepDesign();
        await keepPage(version, page);
        progress("start", 1);
        await changePage();
      },
      dismissed() {
        notice = null;
        remember({ ...known, told: newest.commit });
      },
    });
    notice = { commit: newest.commit, card };
    return card;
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
    writeStored(KEY, known, browserLocal);
  };

  const tell = (): void => {
    const newest = newer();
    if (newest && known.told !== newest.commit) showNotice(newest);
  };

  /** Keeps a version from disk in mind when it is newer. */
  const offer = (page: string, version: Version): boolean => {
    if (!isNewer(version, onDisk?.version ?? build) || version.commit === brokenVersion()) return false;
    onDisk = { version, page, changelog: readPage(page)?.changelog ?? "" };
    return true;
  };

  const fail = (words: string): void => {
    state = "failed";
    problem = words;
    show();
  };

  const take = async (file: File): Promise<void> => {
    const text = await file.text();
    const signed = readPackage(text);
    const page = signed?.page ?? text;
    const found = readPage(page);
    if (!found || (signed && key && !(await isGenuine(signed, key)))) return fail(m.update_trouble_not_slate());
    if (!offer(page, found.version)) return fail(m.update_trouble_not_newer({ date: versionDate(found.version) }));
    state = "idle";
    show();
    open();
  };

  /** Something else on this computer may put the newest version beside the page. */
  const lookBeside = async (): Promise<void> => {
    if (!key) return;
    const newest = newestOf(await readGenuine([ownFolder + PACKAGE_FILE], key, readApart));
    if (!newest) return;
    remember({ ...known, checkedAt: Date.now() });
    if (offer(newest.page, newest.version)) tell();
    show();
  };

  let helper: UpdateHelper | null = null;
  let waiting: AbortController | null = null;
  let reminder: Pick<UpdateNotice, "close"> | null = null;
  const lookForHelper = async (): Promise<void> => {
    helper = await findHelper(ownFolder, readApart);
    show();
  };

  const setDaily = async (isDaily: boolean): Promise<void> => {
    const answer = await askHelper({ task: isDaily ? "on" : "off", folder: ownFolder, read: readApart, open: openLink });
    helper = answer ?? helper;
    const trouble = answer ? answer.problem : m.update_trouble_helper();
    if (trouble) toast(trouble, "warning");
    show();
  };

  const startWaiting = (detail: string): { signal: AbortSignal; close(): void } => {
    state = "checking";
    show();
    reminder?.close();
    reminder = null;
    waiting = new AbortController();
    const card = showUpdateWait({ detail, cancel: () => waiting?.abort() });
    return { signal: waiting.signal, close: card.close };
  };

  /** The computer gets the newest version with its own access to the repository. */
  const fetchThroughHelper = async (): Promise<void> => {
    const { signal, close } = startWaiting(m.update_waiting_helper());
    const answer = await askHelper({ task: "fetch", folder: ownFolder, read: readApart, open: openLink, signal });
    state = "idle";
    if (signal.aborted) return show();
    close();
    helper = answer ?? helper;
    const trouble = answer ? answer.problem : m.update_trouble_helper();
    if (trouble) {
      toast(trouble, "warning");
      return fail(trouble);
    }
    remember({ ...known, told: undefined });
    await lookBeside();
    if (!newer()) toast(m.update_state_current(), "success");
  };

  const download = async (address: string): Promise<void> => {
    const folder = downloads();
    if (!key) return fail(m.update_trouble_unsigned());
    if (!folder) return fail(m.update_trouble_folder());
    const { signal, close } = startWaiting(m.update_waiting_detail({ host: new URL(address).host }));
    const newest = await awaitPackage({
      own: build,
      folders: [folder, ownFolder],
      key,
      signal,
      read: readApart,
      download: () => openLink(address, "_blank"),
    });
    state = "idle";
    if (signal.aborted) return show();
    close();
    if (!newest) {
      toast(m.update_trouble_download(), "warning");
      return fail(m.update_trouble_download());
    }
    remember({ ...known, checkedAt: Date.now(), told: undefined });
    if (offer(newest.page, newest.version)) tell();
    else if (!newer()) toast(m.update_state_current(), "success");
    show();
  };

  const remind = (): void => {
    if (helper?.isDaily || reminder || notice || state === "checking" || Date.now() - (known.checkedAt || Date.parse(build.date)) < WEEK) return;
    reminder = showUpdateReminder({
      check: () => void check(),
      dismissed() {
        reminder = null;
        remember({ ...known, checkedAt: Date.now() });
      },
    });
  };

  const check = async (): Promise<void> => {
    if (state === "checking") return;
    const address = signedInAddress(source());
    if (address) return helper?.hasLink && key ? fetchThroughHelper() : download(address);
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

  const checkWhenDue = async (): Promise<void> => {
    if (!preferences.get().checkUpdates) return;
    await lookBeside();
    const address = signedInAddress(source());
    if (address) remind();
    else if (Date.now() - known.checkedAt >= DAY) void check();
  };
  arrive();
  pageCameUp(build);
  window.setTimeout(() => {
    tell();
    void lookForHelper().then(checkWhenDue);
  }, START_DELAY);
  window.setInterval(() => void checkWhenDue(), HOUR);
  pill.classList.toggle("hidden", !newer());

  return {
    settings() {
      const newest = newer();
      const time = known.checkedAt ? timeOf(known.checkedAt) : "";
      const address = signedInAddress(source());
      return {
        version: versionDate(build),
        signedIn: address
          ? {
              host: new URL(address).host,
              folder: preferences.get().downloadFolder,
              knownFolder: readableFolder(downloads()),
              setFolder(downloadFolder) {
                preferences.change({ ...preferences.get(), downloadFolder });
                if (state === "failed") state = "idle";
                show();
              },
              take: (file) => void take(file),
              helper: helper && { ...helper, fetchedAt: helper.fetchedAt && timeOf(Date.parse(helper.fetchedAt)) },
              setDaily,
            }
          : null,
        state: state !== "idle" ? state : newest ? "available" : known.checkedAt ? "current" : "unknown",
        detail: state === "failed" ? problem : newest ? versionDate(newest) : time && m.update_checked_at({ time }),
        original: build.source,
        chosen: chosen(),
        choose({ url, branch }) {
          preferences.change({ ...preferences.get(), updateUrl: url, updateBranch: branch });
          known = readRemembered(sourceKey(source()));
          onDisk = null;
          waiting?.abort();
          state = "idle";
          show();
          if (!signedInAddress(source())) void check();
        },
        check: () => void check(),
        open,
        kept:
          keptVersion()?.commit === build.commit
            ? {
                save: () => void readKeptPage(build).then((page) => downloadFile("index.html", new Blob([page], { type: "text/html" }))),
                drop: () => void hooks.keepDesign().then(dropPage).then(changePage),
              }
            : null,
      };
    },
    get open() {
      return newer() ? open : null;
    },
  };
}
