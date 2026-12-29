// Comparing the open design with other versions of it, and taking parts over.

import { applyLayerChange, placeBeside, takeScreen } from "../core/compare.ts";
import { findNode, type DesignDoc } from "../core/model.ts";
import type { Editor } from "../core/state.ts";
import { readProjectFile } from "../api/projects.ts";
import { createCompareView } from "../features/versions/compare-view.ts";
import { errorMessage } from "../shared/text.ts";
import { parseInProject } from "./storage.ts";
import { toast } from "./toast.ts";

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
    const mine: Version = { label: "Open design", doc: editor.doc };
    const [before, after] = isOtherNewer ? [mine, other] : [other, mine];
    const wantedSide = isOtherNewer ? "after" : "before";
    const currentSide = isOtherNewer ? "before" : "after";
    compareView.open({
      title,
      before,
      after,
      take: {
        label: isOtherNewer ? "Take this screen over" : "Restore this screen",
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
          toast(wanted ? `Took over ${change.name}` : `Removed ${change.name}`, "success");
        },
      },
      takeLayer: {
        label: isOtherNewer ? "Take this layer" : "Restore this layer",
        run: (screen, change) => {
          let applied = false;
          editor.update((doc) => {
            const currentScreen = screen[currentSide] ? (findNode(doc.root, screen[currentSide]!.id) ?? null) : null;
            applied = applyLayerChange(doc, currentScreen, change, other.doc, wantedSide);
          });
          mine.doc = editor.doc;
          const name = change.path.split(" / ").pop() ?? change.path;
          toast(applied ? `${isOtherNewer ? "Took over" : "Restored"} ${name}` : `Could not apply ${name}`, applied ? "success" : "error");
        },
      },
    });
  }

  async function compareWithSaved(): Promise<void> {
    const { file } = editor;
    if (!file) {
      toast("This design is not part of a project yet", "warning");
      return;
    }
    try {
      const { text } = await readProjectFile(file.project, file.path);
      compareWithOpen("Changes since the last save", { label: "Saved", doc: await parseInProject(file.project, file.path, text) }, false);
    } catch (error) {
      toast(`Could not read the saved design: ${errorMessage(error)}`, "error");
    }
  }

  return {
    withOpen: compareWithOpen,
    withVersion: (entry, doc) =>
      compareWithOpen(`${entry.subject} · ${new Date(entry.date).toLocaleString()}`, { label: `Version ${entry.short}`, doc }, false),
    withSaved: compareWithSaved,
    between(title, before, after) {
      if (after.doc === editor.doc) compareWithOpen(title, before, true);
      else compareView.open({ title, before, after });
    },
  };
}
