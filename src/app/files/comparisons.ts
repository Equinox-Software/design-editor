// Comparing the open design with other versions of it, and taking parts over.

import type { DesignDoc } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import { readProjectFile } from "../../api/projects.ts";
import { createCompareView } from "../../features/versions/compare-view.ts";
import { errorMessage } from "../../shared/text.ts";
import { parseInProject } from "../base/storage.ts";
import { toast } from "../base/toast.ts";
import { m } from "../base/i18n.ts";
import { findNode } from "../../core/design/tree.ts";
import { applyLayerChange, placeBeside, takeScreen } from "../../core/editing/take-changes.ts";

export interface Version {
  label: string;
  doc: DesignDoc;
}

export interface VersionEntry {
  subject: string;
  date: string;
  short: string;
}

export interface Comparisons {
  /** Compares another version with the open design, from which single screens can be taken over. */
  withOpen(title: string, other: Version, isOtherNewer: boolean): void;
  withVersion(entry: VersionEntry, doc: DesignDoc): void;
  withSaved(): Promise<void>;
  /** Compares any two versions; the later one may be the open design. */
  between(title: string, before: Version, after: Version): void;
}

export function createComparisons(editor: Editor): Comparisons {
  const compareView = createCompareView();

  /** Compares another version with the open design, from which single screens can be taken over. */
  function compareWithOpen(title: string, other: Version, isOtherNewer: boolean): void {
    const mine: Version = { label: m.app_compare_open(), doc: editor.doc };
    const [before, after] = isOtherNewer ? [mine, other] : [other, mine];
    const wantedSide = isOtherNewer ? "after" : "before";
    const currentSide = isOtherNewer ? "before" : "after";
    compareView.open({
      title,
      before,
      after,
      take: {
        label: isOtherNewer ? m.app_compare_take_screen() : m.app_compare_restore_screen(),
        run: (change) => {
          const [current, wanted] = isOtherNewer ? [change.before, change.after] : [change.after, change.before];
          editor.update((doc) => {
            if (wanted) {
              const added = takeScreen(doc, current, other.doc, wanted);
              if (!current && !isOtherNewer) return;
              if (!current) placeBeside(doc, [added]);
            } else if (current) doc.root = doc.root.filter((node) => node.id !== current.id);
          });
          mine.doc = editor.doc;
          toast(wanted ? m.app_compare_took({ name: change.name }) : m.app_compare_removed({ name: change.name }), "success");
        },
      },
      takeLayer: {
        label: isOtherNewer ? m.app_compare_take_layer() : m.app_compare_restore_layer(),
        run: (screen, change) => {
          let applied = false;
          editor.update((doc) => {
            const currentScreen = screen[currentSide] ? (findNode(doc.root, screen[currentSide].id) ?? null) : null;
            applied = applyLayerChange(doc, currentScreen, change, other.doc, wantedSide);
          });
          mine.doc = editor.doc;
          const name = change.path.split(" / ").pop() ?? change.path;
          if (!applied) toast(m.app_compare_not_applied({ name }), "error");
          else toast(isOtherNewer ? m.app_compare_took({ name }) : m.app_compare_restored({ name }), "success");
        },
      },
    });
  }

  async function compareWithSaved(): Promise<void> {
    const { file } = editor;
    if (!file) {
      toast(m.app_compare_no_project(), "warning");
      return;
    }
    try {
      const { text } = await readProjectFile(file.project, file.path);
      compareWithOpen(m.app_compare_saved_title(), { label: m.app_compare_saved(), doc: await parseInProject(file.project, file.path, text) }, false);
    } catch (error) {
      toast(m.app_compare_saved_unreadable({ error: errorMessage(error) }), "error");
    }
  }

  return {
    withOpen: compareWithOpen,
    withVersion: (entry, doc) =>
      compareWithOpen(`${entry.subject} · ${new Date(entry.date).toLocaleString()}`, { label: m.app_compare_version({ name: entry.short }), doc }, false),
    withSaved: compareWithSaved,
    between(title, before, after) {
      if (after.doc === editor.doc) compareWithOpen(title, before, true);
      else compareView.open({ title, before, after });
    },
  };
}
