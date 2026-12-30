// The versions of a project under its card, with what each changed.

import { type HistoryEntry, listVersions, readFileAt, readVersion, restoreVersion } from "../../api/projects.ts";
import { highlightHtml } from "../../exchange/code/highlight.ts";
import { m } from "../../paraglide/messages.js";
import { errorMessage } from "../../shared/text.ts";
import { alertBox, say } from "../../ui/alert.ts";
import { whileBusy } from "../../ui/busy.ts";
import { button, el } from "../../ui/dom.ts";
import { showGlyph } from "../../ui/glyphs.ts";
import { formatRelativeDate } from "../../ui/readable.ts";
import { skeleton } from "../../ui/skeleton.ts";
import type { ProjectsContext } from "./context.ts";

export interface VersionList {
  /** Shows the versions of a project in an element, fetching them when they are not known. */
  fill(target: HTMLElement, project: string): void;
  forget(): void;
}

export function createVersionList(context: ProjectsContext): VersionList {
  const known = new Map<string, HistoryEntry[]>();
  const forget = (): void => known.clear();

  return {
    forget,
    fill(target, project) {
      const entries = known.get(project);
      if (entries) {
        target.replaceChildren(drawVersions(context, project, entries));
        return;
      }
      target.replaceChildren(skeleton("history"));
      void listVersions(project, undefined, context.request).then(
        (found) => {
          known.set(project, found);
          target.replaceChildren(drawVersions(context, project, found));
        },
        (cause) => target.replaceChildren(alertBox("error", m.versions_load_failed({ error: errorMessage(cause) }))),
      );
    },
  };
}

function drawVersions(context: ProjectsContext, project: string, entries: HistoryEntry[]): HTMLElement {
  if (entries.length === 0) return el("div", "projects-note", m.versions_none_in_project());
  const list = el("ol", "history-list");
  list.append(...entries.map((entry) => drawVersion(context, project, entry)));
  return list;
}

function drawVersion(context: ProjectsContext, project: string, entry: HistoryEntry): HTMLElement {
  const main = el("div", "history-main");
  main.append(
    el("span", "history-hash", entry.short),
    el("span", "history-subject", entry.subject),
    el("span", "history-date", formatRelativeDate(entry.date)),
  );
  const patch = el("pre", "history-diff");
  patch.hidden = true;
  const actions = el("div", "history-actions");
  const compare = compareButton(context, project, entry);
  if (compare) actions.append(compare);
  actions.append(patchButton(context, project, entry, patch), restoreButton(context, project, entry));
  const row = el("div", "history-row");
  row.append(main, actions);
  const item = el("li", "history-entry");
  item.append(row, patch);
  return item;
}

function patchButton({ request }: ProjectsContext, project: string, entry: HistoryEntry, target: HTMLElement): HTMLButtonElement {
  let isLoaded = false;
  const toggle = button("btn btn-link btn-xs", "", () => {
    const isOpening = target.hidden;
    target.hidden = !isOpening;
    toggle.setAttribute("aria-expanded", String(isOpening));
    if (!isOpening || isLoaded) return;
    isLoaded = true;
    target.replaceChildren(skeleton("diff"));
    void readVersion(project, entry.hash, request).then(
      ({ patch }) => {
        if (patch) target.innerHTML = highlightHtml(patch, "diff");
        else target.textContent = m.versions_diff_none();
      },
      (cause) => say(target, errorMessage(cause), "error"),
    );
  });
  showGlyph(toggle, "diff", m.versions_diff(), m.versions_diff_title());
  toggle.setAttribute("aria-expanded", "false");
  return toggle;
}

/** Restores on a second press, after the first one asked. */
function restoreButton({ request, hooks, reload, openFile }: ProjectsContext, project: string, entry: HistoryEntry): HTMLButtonElement {
  const label = m.versions_restore({ version: entry.short });
  const restore = button("btn btn-link btn-error btn-xs", "", () => {
    if (!restore.classList.contains("armed")) {
      restore.classList.replace("btn-square", "armed");
      restore.textContent = m.versions_confirm();
      restore.setAttribute("aria-label", m.versions_confirm_label({ version: entry.short }));
      return;
    }
    restore.disabled = true;
    restore.textContent = m.versions_restoring();
    void whileBusy(restoreVersion(project, entry.hash, request)).then(
      async () => {
        hooks.toast(m.versions_restored({ version: entry.short, project }), "success");
        await reload();
        const active = hooks.active();
        if (active?.project === project) await openFile(project, active.path);
      },
      (cause) => {
        restore.disabled = false;
        restore.classList.remove("armed");
        showGlyph(restore, "restore", label);
        hooks.toast(m.versions_restore_failed({ error: errorMessage(cause) }), "error");
      },
    );
  });
  showGlyph(restore, "restore", label, m.versions_restore_title());
  return restore;
}

/** Only for the project of the open design; null for the others. */
function compareButton({ request, hooks }: ProjectsContext, project: string, entry: HistoryEntry): HTMLButtonElement | null {
  const { compareVersion } = hooks;
  const file = hooks.active();
  if (!compareVersion || file?.project !== project) return null;
  const compare = button("btn btn-link btn-xs", "", () => {
    void whileBusy(readFileAt(project, entry.hash, file.path, request)).then(
      (text) => compareVersion(project, file.path, entry, text),
      (cause) => hooks.toast(errorMessage(cause), "error"),
    );
  });
  showGlyph(compare, "compare", m.versions_compare(), m.versions_compare_then({ file: file.path }));
  return compare;
}
