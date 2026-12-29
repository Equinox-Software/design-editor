// The History tab: every saved version of the open design by day, with what
// changed in it in words and pictures, to compare or to bring back.

import { skeleton } from "../../ui/skeleton.ts";
import { alertBox, type Toast } from "../../ui/alert.ts";
import type { Editor } from "../../core/state.ts";
import type { DesignDoc } from "../../core/model.ts";
import { compareDesigns, type Comparison, type LayerChange, type ScreenChange } from "../../core/compare.ts";
import { parseDesign } from "../../core/format/parse.ts";
import { serializeDesign } from "../../core/format/serialize.ts";
import { commitAddress } from "../../shared/git-hosts.ts";
import { glyph, glyphButton } from "../../ui/glyphs.ts";
import { apiRequest, type HistoryEntry } from "../projects/projects.ts";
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

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const message = (cause: unknown): string => (cause instanceof Error ? cause.message : String(cause));

const layerLine = ({ kind, path, details }: LayerChange): string => (kind === "added" ? `${path} added` : kind === "removed" ? `${path} removed` : `${path}: ${details.join(", ")}`);

/** What a version changed, one line per layer, the most telling first. */
export function changeLines({ screens, tokens }: Comparison): string[] {
  const own = (kind: ScreenChange["kind"], text: string): string[] => screens.filter((screen) => screen.kind === kind).map(({ name }) => `${text} ${name}`);
  return [
    ...own("added", "New screen"),
    ...own("removed", "Removed screen"),
    ...screens.filter(({ kind }) => kind === "changed").flatMap(({ name, layers }) => layers.map((layer) => (layer.path === name ? layerLine(layer) : `${name} › ${layerLine(layer)}`))),
    ...tokens.map(({ name, before, after }) => (before === null ? `Color ${name} added` : after === null ? `Color ${name} removed` : `Color ${name}: ${before} → ${after}`)),
  ];
}

const dayOf = (date: string): string => {
  const day = new Date(date);
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (day.toDateString() === today.toDateString()) return "Today";
  if (day.toDateString() === yesterday.toDateString()) return "Yesterday";
  return day.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
};

export function createHistoryView(editor: Editor, container: HTMLElement, summary: HTMLElement, hooks: HistoryHooks): HistoryView {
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
      doc = apiRequest<string>(request, `api/projects/${encodeURIComponent(project)}/history/${entry.hash}/file?path=${encodeURIComponent(path)}`).then(parseDesign).catch(() => null);
      docs.set(key, doc);
      // Large designs add up; the last few are enough to go on comparing neighbours.
      if (docs.size > 6) docs.delete(docs.keys().next().value!);
    }
    return doc;
  };

  const pictures = (doc: DesignDoc, { screens }: Comparison): HTMLElement[] => {
    const wanted = screens.filter(({ kind, after }) => after && (kind === "added" || kind === "changed"));
    const drawn = wanted.slice(0, MAX_PICTURES).map(({ name, after }) => {
      const figure = el("figure", "history-picture");
      const picture = createScreenPicture();
      picture.draw(doc, after!, Math.min(1, PICTURE_HEIGHT / after!.h, 150 / after!.w), editor.look);
      picture.element.inert = true;
      figure.title = name;
      figure.append(picture.element, el("figcaption", "", name));
      return figure;
    });
    if (wanted.length > MAX_PICTURES) drawn.push(el("span", "history-more", `+${wanted.length - MAX_PICTURES}`));
    return drawn;
  };

  const describe = (doc: DesignDoc, before: DesignDoc | null, isFirst: boolean): HTMLElement[] => {
    const comparison = compareDesigns(before ?? { ...doc, root: [], tokens: doc.tokens }, doc);
    const lines = isFirst && !before ? [`First version with ${doc.root.length} ${doc.root.length === 1 ? "screen" : "screens"}`] : changeLines(comparison);
    const list = el("ul", "history-changes");
    list.append(...lines.slice(0, MAX_LINES).map((line) => el("li", "", line)));
    if (lines.length === 0) list.append(el("li", "", "No visible change"));
    if (lines.length > MAX_LINES) {
      const more = el("button", "link-btn", `${lines.length - MAX_LINES} more`);
      more.type = "button";
      more.addEventListener("click", () => {
        more.parentElement!.remove();
        list.append(...lines.slice(MAX_LINES, 200).map((line) => el("li", "", line)));
      });
      const item = el("li");
      item.append(more);
      list.append(item);
    }
    const strip = el("div", "history-pictures");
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
      const parts = doc ? describe(doc, before, !older && entries!.length < MAX_ENTRIES) : [alertBox("error", "The design cannot be read in this version")];
      changes.set(entry.hash, parts);
      holder.replaceChildren(...parts);
      // Lets the page answer between two large designs.
      await new Promise((resolve) => setTimeout(resolve));
    }
  };

  const bringBack = async (entry: HistoryEntry): Promise<void> => {
    const doc = await docAt(entry);
    if (!doc) return hooks.toast("The design cannot be read in this version", "error");
    // Comments are about the work, not part of a version.
    editor.update((current) => {
      for (const key of Object.keys(current) as Array<keyof DesignDoc>) if (key !== "comments" && !(key in doc)) delete current[key];
      Object.assign(current, parseDesign(serializeDesign(doc)), { comments: current.comments });
    });
    hooks.toast("This version is back on the canvas. Save to keep it, undo to go back", "success");
  };

  const row = (entry: HistoryEntry): { item: HTMLElement; holder: HTMLElement } => {
    const item = el("li", "history-version");
    const head = el("div", "history-version-head");
    const isPlain = /^(?:Save|Update) \S+\.slate$/.test(entry.subject);
    const time = el("time", "history-time", new Date(entry.date).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }));
    time.dateTime = entry.date;
    const web = remote && commitAddress(remote, entry.hash);
    const hash = el(web ? "a" : "span", "history-hash", entry.short);
    if (web) Object.assign(hash, { href: web, target: "_blank", rel: "noreferrer", title: "Open at the git provider" });
    head.append(time, el("strong", "history-note", isPlain ? "Saved" : entry.subject), el("span", "history-author", entry.author), hash);
    head.append(
      glyphButton("link-btn", "compare", "Compare", "Compare with the open design", () => void docAt(entry).then((doc) => (doc ? hooks.compare(entry, doc) : hooks.toast("The design cannot be read in this version", "error")))),
      glyphButton("link-btn", "restore", "Bring back", "Bring this version back onto the canvas", () => void bringBack(entry)),
    );
    const holder = el("div", "history-what");
    holder.append(skeleton("changes"));
    item.append(head, holder);
    return { item, holder };
  };

  const saveForm = (): HTMLElement => {
    const form = el("form", "history-save");
    const isDirty = hooks.isDirty();
    const note = el("input");
    Object.assign(note, { type: "text", placeholder: isDirty ? "What did you change? (optional)" : "Everything is saved", disabled: !isDirty, maxLength: 200 });
    note.setAttribute("aria-label", "Note for the new version");
    const save = el("button", "primary-btn", "Save version");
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
      summary.textContent = "";
      const empty = el("div", "empty-note");
      empty.append(glyph("history"), "Save this design in a project to keep every version of it.");
      container.replaceChildren(empty);
      return;
    }
    summary.textContent = entries ? `${entries.length} ${entries.length === 1 ? "version" : "versions"} of ${editor.file.path}` : "";
    const parts: HTMLElement[] = [saveForm()];
    if (failure) parts.push(alertBox("error", failure));
    else if (!entries) parts.push(skeleton("versions"));
    else if (entries.length === 0) parts.push(el("p", "empty-note", "No versions yet. Each save makes one."));
    const holders = new Map<string, HTMLElement>();
    let day = "";
    let list: HTMLElement | null = null;
    for (const entry of entries?.slice(0, limit) ?? []) {
      if (dayOf(entry.date) !== day || !list) {
        day = dayOf(entry.date);
        list = el("ol", "history-day");
        parts.push(el("h3", "history-date-head", day), list);
      }
      const { item, holder } = row(entry);
      holders.set(entry.hash, holder);
      list.append(item);
    }
    if ((entries?.length ?? 0) > limit) {
      const more = el("button", "ghost-btn", "Show older versions");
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
      const [history, url] = await Promise.all([apiRequest<{ entries: HistoryEntry[] }>(request, `api/projects/${encodeURIComponent(file.project)}/history?path=${encodeURIComponent(file.path)}`), hooks.remote(file.project)]);
      if (loadedFor !== key) return;
      entries = history.entries;
      remote = url;
    } catch (cause) {
      if (loadedFor !== key) return;
      failure = `Could not load the versions: ${message(cause)}`;
    }
    render(true);
  };

  return { show: () => render(true), render: () => render() };
}
