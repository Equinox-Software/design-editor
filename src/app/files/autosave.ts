// Keeps changes: in this browser moments after they are made, and in the project file at the chosen interval.

import { serializeDesign } from "../../core/format/serialize.ts";
import type { Editor } from "../../core/editing/state.ts";
import type { FileSession } from "../../features/projects/file-session.ts";
import type { Settings } from "../../features/settings/settings.ts";
import { designStorage, recoveryStore } from "../base/storage.ts";
import { m } from "../base/i18n.ts";
import { toast } from "../base/toast.ts";

/** How long the design rests before the browser keeps it. */
const REST_MS = 400;

export interface AutoSaveStatus {
  /** The browser could not hold the design, so only its file has the changes. */
  keptInBrowser: boolean;
  /** The latest edit is not yet written to browser storage. */
  pending: boolean;
  lastKeptAt: number | null;
  lastSnapshotAt: number | null;
  autoSaveOn: boolean;
}

export interface AutoSave {
  /** Starts the interval again after its settings changed. */
  replan(): void;
  /** Keeps the latest edit in the browser right away; rejects when it cannot hold the design. */
  keepNow(): Promise<void>;
  /** The browser could not hold the design, so only its file has the changes. */
  isKeptInBrowser(): boolean;
  status(): AutoSaveStatus;
}

export function createAutoSave(
  editor: Editor,
  session: FileSession,
  settings: () => Settings,
  snapshotTaken: () => void,
  changed: () => void = () => {},
): AutoSave {
  let isKept = true;
  let queue: Promise<void> = Promise.resolve();
  let restTimer = 0;
  let intervalTimer = 0;
  let keptRevision = editor.docRevision;
  let savedRevision = editor.docRevision;
  let lastKeptAt: number | null = null;
  let lastSnapshotAt: number | null = null;

  const keepInBrowser = (text: string, revision: number): void => {
    queue = queue.then(async () => {
      try {
        await designStorage.save(text);
        isKept = true;
        lastKeptAt = Date.now();
        savedRevision = Math.max(savedRevision, revision);
      } catch {
        if (isKept) toast(m.app_save_too_big(), "warning");
        isKept = false;
      }
      changed();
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
    const revision = editor.docRevision;
    keepInBrowser(text, revision);
    session.check(text);
    const step = editor.history().find((item) => item.current)?.label;
    void recoveryStore
      .record(text, { name: editor.doc.name, label: step && step !== editor.stepTexts.start() ? step : m.app_save_autosave() })
      .then((isTaken) => {
        if (isTaken) {
          lastSnapshotAt = Date.now();
          snapshotTaken();
        }
        changed();
      });
  };

  editor.onChange(() => {
    if (keptRevision === editor.docRevision) return;
    keptRevision = editor.docRevision;
    // A drag fires on every pointer move. Let it finish before serializing and
    // writing a large design; the commit after the drop triggers this again.
    if (editor.isPending()) return;
    window.clearTimeout(restTimer);
    restTimer = window.setTimeout(keep, REST_MS);
    plan();
  });

  return {
    replan() {
      stop();
      plan();
      changed();
    },
    async keepNow() {
      window.clearTimeout(restTimer);
      keep();
      await queue;
      if (!isKept) throw new Error(m.update_save_first());
    },
    isKeptInBrowser: () => isKept,
    status: () => ({
      keptInBrowser: isKept,
      pending: savedRevision !== editor.docRevision,
      lastKeptAt,
      lastSnapshotAt,
      autoSaveOn: settings().autoSave && editor.file !== null,
    }),
  };
}
