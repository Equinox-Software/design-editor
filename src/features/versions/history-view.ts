// The History tab: every saved version of the open design by day, with what
// changed in it in words and pictures, to compare or to bring back.

import { type HistoryEntry, listVersions } from "../../api/projects.ts";
import type { DesignDoc } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import { parseDesign } from "../../core/format/parse.ts";
import { serializeDesign } from "../../core/format/serialize.ts";
import { m } from "../../paraglide/messages.js";
import { errorMessage } from "../../shared/text.ts";
import { alertBox, type Toast } from "../../ui/alert.ts";
import { button, el } from "../../ui/dom.ts";
import { emptyState } from "../../ui/empty.ts";
import { skeleton } from "../../ui/skeleton.ts";
import { describeVersion } from "./version-changes.ts";
import { createVersionDocs } from "./version-docs.ts";
import { dayOf, versionRow } from "./version-row.ts";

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

const PAGE = 15;
/** How many versions the server lists. */
const MAX_ENTRIES = 50;

/** The field for a note and the button that saves; `saved` is called afterwards. */
function saveForm({ isDirty, save }: HistoryHooks, saved: () => void): HTMLElement {
  const canSave = isDirty();
  const note = el("input", "input input-sm flex-1");
  Object.assign(note, { type: "text", placeholder: canSave ? m.versions_note_placeholder() : m.versions_all_saved(), disabled: !canSave, maxLength: 200 });
  note.setAttribute("aria-label", m.versions_note());
  const submit = el("button", "btn btn-primary btn-sm", m.versions_save());
  Object.assign(submit, { type: "submit", disabled: !canSave });
  const form = el("form", "flex gap-2");
  form.append(note, submit);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    submit.disabled = true;
    void save(note.value.trim()).then(saved);
  });
  return form;
}

/** Puts an older design in place of the open one. Comments are about the work, not part of a version. */
function replaceDesign(current: DesignDoc, older: DesignDoc): void {
  for (const key of Object.keys(current) as Array<keyof DesignDoc>) if (key !== "comments" && !(key in older)) delete current[key];
  Object.assign(current, parseDesign(serializeDesign(older)), { comments: current.comments });
}

export function createHistoryView(editor: Editor, container: HTMLElement, hooks: HistoryHooks): HistoryView {
  const request = hooks.request ?? fetch;
  const docs = createVersionDocs(request);
  /** What the versions changed, by their hash. */
  const changes = new Map<string, HTMLElement[]>();
  let entries: HistoryEntry[] | null = null;
  let limit = PAGE;
  let failure = "";
  let remote: string | null = null;
  /** The design and its version the list was loaded for. */
  let loadedDesign = "";
  let loadedFor = "";
  let shown = "";
  let drawnLook = editor.look;

  const designKey = (): string => (editor.file ? `${editor.file.project}\n${editor.file.path}` : "");
  const versionKey = (): string => (editor.file ? `${designKey()}\n${editor.file.version}` : "");
  const isVisible = (): boolean => container.offsetParent !== null;
  const docAt = ({ hash }: HistoryEntry): Promise<DesignDoc | null> => docs.at(editor.file!.project, editor.file!.path, hash);

  const load = async (): Promise<void> => {
    const { file } = editor;
    if (loadedDesign !== designKey()) {
      entries = null;
      limit = PAGE;
      changes.clear();
      docs.clear();
    }
    const key = versionKey();
    loadedDesign = designKey();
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

  /** Fills in what changed, one version after the other, while the tab is looked at. */
  const fillChanges = async (holders: Map<string, HTMLElement>): Promise<void> => {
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
      const parts = doc ? describeVersion(doc, before, !older && entries!.length < MAX_ENTRIES, editor.look) : [alertBox("error", m.versions_unreadable())];
      changes.set(entry.hash, parts);
      holder.replaceChildren(...parts);
      // Lets the page answer between two large designs.
      await new Promise((resolve) => setTimeout(resolve));
    }
  };

  /** Runs with the design of a version, or says that it cannot be read. */
  const withDoc = async (entry: HistoryEntry, run: (doc: DesignDoc) => void): Promise<void> => {
    const doc = await docAt(entry);
    if (doc) run(doc);
    else hooks.toast(m.versions_unreadable(), "error");
  };
  const actions = {
    compare: (entry: HistoryEntry) => void withDoc(entry, (doc) => hooks.compare(entry, doc)),
    bringBack: (entry: HistoryEntry) =>
      void withDoc(entry, (doc) => {
        editor.update((current) => replaceDesign(current, doc));
        hooks.toast(m.versions_back(), "success");
      }),
  };

  const listState = (): HTMLElement[] => {
    if (failure) return [alertBox("error", failure)];
    if (!entries) return [skeleton("versions")];
    return entries.length === 0 ? [emptyState("history", m.versions_none(), m.versions_none_text())] : [];
  };

  /** A heading and a list for each day. */
  const dayLists = (holders: Map<string, HTMLElement>): HTMLElement[] => {
    const parts: HTMLElement[] = [];
    let day = "";
    for (const entry of entries?.slice(0, limit) ?? []) {
      if (dayOf(entry.date) !== day) {
        day = dayOf(entry.date);
        parts.push(el("h3", "mt-4.5 mb-0.5 mx-0 text-muted text-sm font-semibold", day), el("ol", "m-0 p-0 list-none"));
      }
      const { item, changes: holder } = versionRow(entry, remote, actions);
      holders.set(entry.hash, holder);
      parts.at(-1)!.append(item);
    }
    return parts;
  };

  const olderButton = (): HTMLElement[] => {
    if ((entries?.length ?? 0) <= limit) return [];
    const showOlder = (): void => {
      limit += PAGE;
      render(true);
    };
    return [button("btn btn-outline btn-sm", m.versions_older(), showOlder)];
  };

  const render = (isForced = false): void => {
    if (!isVisible()) return;
    const state = `${versionKey()}|${hooks.isDirty()}|${editor.look}`;
    if (!isForced && state === shown) return;
    if (loadedFor !== versionKey()) void load();
    shown = state;
    if (drawnLook !== editor.look) changes.clear();
    drawnLook = editor.look;
    if (!editor.file) {
      container.replaceChildren(emptyState("history", m.versions_not_kept(), m.versions_not_kept_text()));
      return;
    }
    const holders = new Map<string, HTMLElement>();
    const form = saveForm(hooks, () => render(true));
    container.replaceChildren(form, ...listState(), ...dayLists(holders), ...olderButton());
    void fillChanges(holders);
  };

  return { show: () => render(true), render: () => render() };
}
