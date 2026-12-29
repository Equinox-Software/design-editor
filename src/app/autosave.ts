// Keeps changes: in this browser moments after they are made, and in the project file at the chosen interval.

import { serializeDesign } from "../core/format/serialize.ts";
import type { Editor } from "../core/state.ts";
import type { FileSession } from "../features/projects/file-session.ts";
import type { Settings } from "../features/settings/settings.ts";
import { designStorage, recoveryStore } from "./storage.ts";
import { toast } from "./toast.ts";

/** How long the design rests before the browser keeps it. */
const REST_MS = 400;

export interface AutoSave {
  /** Starts the interval again after its settings changed. */
  replan(): void;
  /** The browser could not hold the design, so only its file has the changes. */
  isKeptInBrowser(): boolean;
}

export function createAutoSave(editor: Editor, session: FileSession, settings: () => Settings, snapshotTaken: () => void): AutoSave {
  let isKept = true;
  let queue: Promise<void> = Promise.resolve();
  let restTimer = 0;
  let intervalTimer = 0;
  let keptRevision = editor.docRevision;

  const keepInBrowser = (text: string): void => {
    queue = queue.then(async () => {
      try {
        await designStorage.save(text);
        isKept = true;
      } catch {
        if (isKept) toast("This design is too big to keep in the browser - save it to a project or a file", "warning");
        isKept = false;
      }
    });
  };

  const stop = (): void => {
    window.clearTimeout(intervalTimer);
    intervalTimer = 0;
  };

  /** Saves once per interval while there are unsaved changes, however long the editing goes on. */
  const plan = (): void => {
    if (!settings().autoSave || !editor.file) return stop();
    intervalTimer ||= window.setTimeout(() => {
      intervalTimer = 0;
      session.check(serializeDesign(editor.doc));
      if (!session.isDirty()) return;
      void session.save(undefined, true).then((isSaved) => {
        // Changes made while the file was written wait for the next round.
        if (isSaved && session.isDirty()) plan();
      });
    }, settings().autoSaveInterval * 1000);
  };

  const keep = (): void => {
    const text = serializeDesign(editor.doc);
    keepInBrowser(text);
    session.check(text);
    const step = editor.history().find((item) => item.current)?.label;
    void recoveryStore.record(text, { name: editor.doc.name, label: step && step !== "Start" ? step : "Autosave" }).then((isTaken) => {
      if (isTaken) snapshotTaken();
    });
  };

  editor.onChange(() => {
    if (keptRevision === editor.docRevision) return;
    keptRevision = editor.docRevision;
    window.clearTimeout(restTimer);
    restTimer = window.setTimeout(keep, REST_MS);
    plan();
  });

  return {
    replan() {
      stop();
      plan();
    },
    isKeptInBrowser: () => isKept,
  };
}
