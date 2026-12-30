// The History tab: every saved version of the open design by day, with what
// changed in it in words and pictures, to compare or to bring back.

import { m } from "../../paraglide/messages.js";
import { getLocale } from "../../paraglide/runtime.js";
import { errorMessage } from "../../shared/text.ts";
import { HISTORY_HASH, HISTORY_TIME } from "../../ui/classes.ts";
import { el } from "../../ui/dom.ts";
import { emptyState } from "../../ui/empty.ts";
import { skeleton } from "../../ui/skeleton.ts";
import { alertBox, type Toast } from "../../ui/alert.ts";
import type { Editor } from "../../core/editing/state.ts";
import type { DesignDoc } from "../../core/design/model.ts";
import { compareDesigns, type Comparison, type LayerChange, type ScreenChange } from "../../core/editing/compare.ts";
import { parseDesign } from "../../core/format/parse.ts";
import { serializeDesign } from "../../core/format/serialize.ts";
import { commitAddress } from "../../shared/git-hosts.ts";
import { glyphButton } from "../../ui/glyphs.ts";
import { type HistoryEntry, listVersions, readFileAt } from "../../api/projects.ts";
import { createScreenPicture } from "../../canvas/screen-picture.ts";

export interface HistoryHooks {
  toast: Toast;
  isDirty(): boolean;
  /** Saves the open design with a note; false when that did not work. */
  save(note: string): Promise<boolean>;
  compare(entry: HistoryEntry, doc: DesignDoc): void;
  /** Where the versions of a project are pushed to, for links to them. */
  remote(project: string): Promise<string | null>;
  request?: typeof fetch;
}

export interface HistoryView {
  show(): void;
  render(): void;
}

const MAX_LINES = 4;
const MAX_PICTURES = 4;
const PICTURE_HEIGHT = 92;
const PAGE = 15;
/** How many versions the server lists. */
const MAX_ENTRIES = 50;

const layerLine = ({ kind, path, details }: LayerChange): string =>
  kind === "added"
    ? m.versions_layer_added({ layer: path })
    : kind === "removed"
      ? m.versions_layer_removed({ layer: path })
      : `${path}: ${details.join(", ")}`;

/** What a version changed, one line per layer, the most telling first. */
export function changeLines({ screens, tokens }: Comparison): string[] {
  const own = (kind: ScreenChange["kind"], text: (screen: { screen: string }) => string): string[] =>
    screens.filter((screen) => screen.kind === kind).map(({ name }) => text({ screen: name }));
  return [
    ...own("added", m.versions_screen_added),
    ...own("removed", m.versions_screen_removed),
    ...screens
      .filter(({ kind }) => kind === "changed")
      .flatMap(({ name, layers }) => layers.map((layer) => (layer.path === name ? layerLine(layer) : `${name} › ${layerLine(layer)}`))),
    ...tokens.map(({ name, before, after }) =>
      before === null
        ? m.versions_color_added({ token: name })
        : after === null
          ? m.versions_color_removed({ token: name })
          : m.versions_color_changed({ token: name, before, after }),
    ),
  ];
}

const dateLocale = (): string => (getLocale() === "de" ? "de-DE" : "en-GB");

const dayOf = (date: string): string => {
  const day = new Date(date);
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (day.toDateString() === today.toDateString()) return m.versions_today();
  if (day.toDateString() === yesterday.toDateString()) return m.versions_yesterday();
  return day.toLocaleDateString(dateLocale(), { weekday: "long", day: "numeric", month: "long", year: "numeric" });
};

export function createHistoryView(editor: Editor, container: HTMLElement, hooks: HistoryHooks): HistoryView {
  const request = hooks.request ?? fetch;
  let entries: HistoryEntry[] | null = null;
  let limit = PAGE;
  /** Project, file and version the list was loaded for. */
  let loadedFor = "";
  let failure = "";
  let shown = "";
  let remote: string | null = null;
  const docs = new Map<string, Promise<DesignDoc | null>>();
  const changes = new Map<string, HTMLElement[]>();
  let drawnLook = editor.look;

  const fileKey = (): string => (editor.file ? `${editor.file.project}\n${editor.file.path}\n${editor.file.version}` : "");
  const isVisible = (): boolean => container.offsetParent !== null;

  /** The design as it was in a version; null when it did not exist or cannot be read. */
  const docAt = (entry: HistoryEntry): Promise<DesignDoc | null> => {
    const { project, path } = editor.file!;
    const key = `${project}\n${path}\n${entry.hash}`;
    let doc = docs.get(key);
    if (!doc) {
      doc = readFileAt(project, entry.hash, path, request)
        .then(parseDesign)
        .catch(() => null);
      docs.set(key, doc);
      // Large designs add up; the last few are enough to go on comparing neighbours.
      if (docs.size > 6) docs.delete(docs.keys().next().value!);
    }
    return doc;
  };

  const pictures = (doc: DesignDoc, { screens }: Comparison): HTMLElement[] => {
    const wanted = screens.filter(({ kind, after }) => after && (kind === "added" || kind === "changed"));
    const drawn = wanted.slice(0, MAX_PICTURES).map(({ name, after }) => {
      const figure = el(
        "figure",
        "history-picture m-0 [&_figcaption]:max-w-37.5 [&_figcaption]:mt-0.75 [&_figcaption]:overflow-hidden [&_figcaption]:text-muted [&_figcaption]:text-xs [&_figcaption]:text-ellipsis [&_figcaption]:whitespace-nowrap",
      );
      const picture = createScreenPicture();
      picture.draw(doc, after!, Math.min(1, PICTURE_HEIGHT / after!.h, 150 / after!.w), editor.look);
      picture.element.inert = true;
      figure.title = name;
      figure.append(picture.element, el("figcaption", "", name));
      return figure;
    });
    if (wanted.length > MAX_PICTURES) drawn.push(el("span", "self-center text-muted text-sm", `+${wanted.length - MAX_PICTURES}`));
    return drawn;
  };

  const describe = (doc: DesignDoc, before: DesignDoc | null, isFirst: boolean): HTMLElement[] => {
    const comparison = compareDesigns(before ?? { ...doc, root: [], tokens: doc.tokens }, doc);
    const lines = isFirst && !before ? [m.versions_first({ count: doc.root.length })] : changeLines(comparison);
    const list = el("ul", "history-changes mt-1 mb-0 mx-0 p-0 text-muted text-sm leading-[1.55] list-none wrap-anywhere [&_.btn-link]:pl-0");
    list.append(...lines.slice(0, MAX_LINES).map((line) => el("li", "", line)));
    if (lines.length === 0) list.append(el("li", "", m.versions_no_change()));
    if (lines.length > MAX_LINES) {
      const more = el("button", "btn btn-link btn-xs", m.versions_more({ count: lines.length - MAX_LINES }));
      more.type = "button";
      more.addEventListener("click", () => {
        more.parentElement!.remove();
        list.append(...lines.slice(MAX_LINES, 200).map((line) => el("li", "", line)));
      });
      const item = el("li");
      item.append(more);
      list.append(item);
    }
    const strip = el("div", "flex flex-wrap items-start gap-2.5 mt-2");
    strip.append(...pictures(doc, comparison));
    return strip.childElementCount > 0 ? [list, strip] : [list];
  };

  /** Fills in what changed, one version after the other, while the tab is looked at. */
  const fill = async (holders: Map<string, HTMLElement>): Promise<void> => {
    const key = loadedFor;
    for (const [index, entry] of (entries ?? []).slice(0, limit).entries()) {
      const holder = holders.get(entry.hash)!;
      const known = changes.get(entry.hash);
      if (known) {
        holder.replaceChildren(...known);
        continue;
      }
      const older = entries![index + 1];
      const [doc, before] = [await docAt(entry), older ? await docAt(older) : null];
      if (loadedFor !== key || !holder.isConnected || !isVisible()) return;
      const parts = doc ? describe(doc, before, !older && entries!.length < MAX_ENTRIES) : [alertBox("error", m.versions_unreadable())];
      changes.set(entry.hash, parts);
      holder.replaceChildren(...parts);
      // Lets the page answer between two large designs.
      await new Promise((resolve) => setTimeout(resolve));
    }
  };

  const bringBack = async (entry: HistoryEntry): Promise<void> => {
    const doc = await docAt(entry);
    if (!doc) return hooks.toast(m.versions_unreadable(), "error");
    // Comments are about the work, not part of a version.
    editor.update((current) => {
      for (const key of Object.keys(current) as Array<keyof DesignDoc>) if (key !== "comments" && !(key in doc)) delete current[key];
      Object.assign(current, parseDesign(serializeDesign(doc)), { comments: current.comments });
    });
    hooks.toast(m.versions_back(), "success");
  };

  const row = (entry: HistoryEntry): { item: HTMLElement; holder: HTMLElement } => {
    const item = el("li", "history-version pt-2.5 pb-3 px-0 border-b border-b-base-300");
    const head = el("div", "history-version-head flex items-center gap-2 text-base");
    const isPlain = /^(?:Save|Update) \S+\.slate$/.test(entry.subject);
    const time = el("time", HISTORY_TIME, new Date(entry.date).toLocaleTimeString(dateLocale(), { hour: "2-digit", minute: "2-digit" }));
    time.dateTime = entry.date;
    const web = remote && commitAddress(remote, entry.hash);
    const hash = el(web ? "a" : "span", HISTORY_HASH, entry.short);
    if (web) Object.assign(hash, { href: web, target: "_blank", rel: "noreferrer", title: m.versions_open_provider() });
    head.append(
      time,
      el("strong", "history-note min-w-0 truncate font-semibold", isPlain ? m.versions_saved() : entry.subject),
      el("span", "flex-1 min-w-0 truncate text-muted text-sm max-[601px]:invisible", entry.author),
      hash,
    );
    head.append(
      glyphButton(
        "btn btn-link btn-xs",
        "compare",
        m.versions_compare(),
        m.versions_compare_open(),
        () => void docAt(entry).then((doc) => (doc ? hooks.compare(entry, doc) : hooks.toast(m.versions_unreadable(), "error"))),
      ),
      glyphButton("btn btn-link btn-xs", "restore", m.versions_bring_back(), m.versions_bring_back_title(), () => void bringBack(entry)),
    );
    const holder = el("div", "history-what pl-12 max-[601px]:pl-0");
    holder.append(skeleton("changes"));
    item.append(head, holder);
    return { item, holder };
  };

  const saveForm = (): HTMLElement => {
    const form = el("form", "flex gap-2 [&_input]:flex-1");
    const isDirty = hooks.isDirty();
    const note = el("input", "input input-sm");
    Object.assign(note, { type: "text", placeholder: isDirty ? m.versions_note_placeholder() : m.versions_all_saved(), disabled: !isDirty, maxLength: 200 });
    note.setAttribute("aria-label", m.versions_note());
    const save = el("button", "btn btn-primary btn-sm", m.versions_save());
    save.type = "submit";
    save.disabled = !isDirty;
    form.append(note, save);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      save.disabled = true;
      void hooks.save(note.value.trim()).then(() => render(true));
    });
    return form;
  };

  const render = (isForced = false): void => {
    if (!isVisible()) return;
    const state = `${fileKey()}|${hooks.isDirty()}|${editor.look}`;
    if (!isForced && state === shown) return;
    if (loadedFor !== fileKey()) void load();
    shown = state;
    if (drawnLook !== editor.look) changes.clear();
    drawnLook = editor.look;
    if (!editor.file) {
      container.replaceChildren(emptyState("history", m.versions_not_kept(), m.versions_not_kept_text()));
      return;
    }
    const parts: HTMLElement[] = [saveForm()];
    if (failure) parts.push(alertBox("error", failure));
    else if (!entries) parts.push(skeleton("versions"));
    else if (entries.length === 0) parts.push(emptyState("history", m.versions_none(), m.versions_none_text()));
    const holders = new Map<string, HTMLElement>();
    let day = "";
    let list: HTMLElement | null = null;
    for (const entry of entries?.slice(0, limit) ?? []) {
      if (dayOf(entry.date) !== day || !list) {
        day = dayOf(entry.date);
        list = el("ol", "m-0 p-0 list-none");
        parts.push(el("h3", "mt-4.5 mb-0.5 mx-0 text-muted text-sm font-semibold", day), list);
      }
      const { item, holder } = row(entry);
      holders.set(entry.hash, holder);
      list.append(item);
    }
    if ((entries?.length ?? 0) > limit) {
      const more = el("button", "btn btn-outline btn-sm", m.versions_older());
      more.type = "button";
      more.addEventListener("click", () => {
        limit += PAGE;
        render(true);
      });
      parts.push(more);
    }
    container.replaceChildren(...parts);
    void fill(holders);
  };

  const load = async (): Promise<void> => {
    const key = fileKey();
    const { file } = editor;
    if (loadedFor.split("\n", 2).join("\n") !== key.split("\n", 2).join("\n")) {
      entries = null;
      limit = PAGE;
      changes.clear();
      docs.clear();
    }
    loadedFor = key;
    failure = "";
    if (!file) return;
    try {
      const [versions, url] = await Promise.all([listVersions(file.project, file.path, request), hooks.remote(file.project)]);
      if (loadedFor !== key) return;
      entries = versions;
      remote = url;
    } catch (cause) {
      if (loadedFor !== key) return;
      failure = m.versions_list_failed({ error: errorMessage(cause) });
    }
    render(true);
  };

  return { show: () => render(true), render: () => render() };
}
